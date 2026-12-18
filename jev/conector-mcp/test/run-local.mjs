// Sobe o build de produção com a TypeSafe simulada e testa pelo HTTP.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { callTool, rpc } from "../scripts/client.mjs";

const PORT = 3917;
const URL_ = `http://127.0.0.1:${PORT}/api/mcp`;
const TOKEN = "local-test-token-".padEnd(48, "x");
const FAKE_KEY = "fake-typesafe-key-for-tests";

let logs = "";
let server;
async function start(extraEnv = {}) {
  server = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    env: {
      ...process.env,
      JEV_THRESHOLD_CHOICE: "",
      JEV_THRESHOLD_NOUL: "",
      JEV_THRESHOLD_SCORE: "",
      ...extraEnv,
      NODE_OPTIONS: "--import ./test/mock-typesafe.mjs",
      MCP_AUTH_TOKEN: TOKEN,
      TYPESAFE_API_KEY: FAKE_KEY,
    },
  });
  server.stdout.on("data", (d) => (logs += d));
  server.stderr.on("data", (d) => (logs += d));
  for (let i = 0; i < 60; i++) {
    if (await fetch(URL_).then(() => true, () => false)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("servidor não subiu");
}
const stop = () =>
  new Promise((r) => (server.exitCode === null ? server.once("exit", r).kill() : r()));

const out = (res) => JSON.parse(res.body.result.content[0].text);
let passed = 0;
const check = async (name, fn) => {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
};

try {
  await start();

  await check("sem token: 401", async () => {
    assert.equal((await rpc(URL_, null, "tools/list")).status, 401);
    assert.equal((await fetch(URL_)).status, 401);
  });
  await check("token errado: 401", async () => {
    assert.equal((await rpc(URL_, TOKEN.replace("x", "y"), "tools/list")).status, 401);
  });
  await check("initialize", async () => {
    const res = await rpc(URL_, TOKEN, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    });
    assert.equal(res.body.result.serverInfo.name, "jev");
  });
  await check("lista as três ferramentas com as entradas do plugin", async () => {
    const res = await rpc(URL_, TOKEN, "tools/list");
    const tools = Object.fromEntries(
      res.body.result.tools.map((t) => [t.name, [Object.keys(t.inputSchema.properties), t.inputSchema.required]]),
    );
    const base = ["state", "instructions", "criteria"];
    assert.deepEqual(tools, {
      jev_choice: [[...base, "model"], base],
      jev_noul: [["state", "instructions", "true_desc", "false_desc", "model"], ["state", "instructions"]],
      jev_score: [[...base, "model"], base],
    });
  });
  await check("jev_choice", async () => {
    const r = out(await callTool(URL_, TOKEN, "jev_choice", {
      state: "s", instructions: "q", criteria: '{"a":"first option rubric","b":"second choice text"}',
    }));
    assert.equal(r.choice, "a");
    assert.equal(r.gated.action, "auto");
    assert.equal(r.model, "jev-latest");
  });
  await check("jev_noul", async () => {
    const r = out(await callTool(URL_, TOKEN, "jev_noul", { state: "s", instructions: "q" }));
    assert.deepEqual([r.noul, r.is_yes, r.confidence, r.gated.action], [0.6, true, 0.6, "escalate"]);
  });
  await check("jev_score", async () => {
    const r = out(await callTool(URL_, TOKEN, "jev_score", { state: "s", instructions: "q", criteria: '["low","high"]' }));
    assert.deepEqual([r.score, r.gated.action], [1.2, "escalate"]);
  });
  await check("teto de entrada e critérios inválidos", async () => {
    const bad = [
      ["jev_noul", { state: "a".repeat(60_001), instructions: "q" }],
      ["jev_noul", { state: "s", instructions: "a".repeat(4_001) }],
      ["jev_choice", { state: "s", instructions: "q", criteria: "not json" }],
      ["jev_choice", { state: "s", instructions: "q", criteria: '{"only":"one"}' }],
      ["jev_score", { state: "s", instructions: "q", criteria: JSON.stringify(Array(11).fill("x")) }],
    ];
    for (const [name, args] of bad) {
      const res = await callTool(URL_, TOKEN, name, args);
      assert.ok(res.body.error || res.body.result.isError, `${name} deveria recusar`);
    }
    const huge = await callTool(URL_, TOKEN, "jev_noul", { state: "a".repeat(600_000), instructions: "q" });
    assert.equal(huge.status, 413);
  });
  await check("erro da TypeSafe não vaza a chave", async () => {
    const res = await callTool(URL_, TOKEN, "jev_noul", { state: "force-error", instructions: "q" });
    assert.match(res.text, /Jev API 401/);
    assert.ok(!res.text.includes(FAKE_KEY));
  });
  await check("logs sem chave, token ou conteúdo", async () => {
    assert.match(logs, /\[jev-mcp\] jev_noul/);
    for (const secret of [FAKE_KEY, TOKEN, "force-error"]) assert.ok(!logs.includes(secret));
  });

  await check("limiares ajustados por variável de ambiente; inválido cai no padrão", async () => {
    await stop();
    await start({ JEV_THRESHOLD_CHOICE: "75", JEV_THRESHOLD_NOUL: "0.55", JEV_THRESHOLD_SCORE: "0.4" });
    const noul = out(await callTool(URL_, TOKEN, "jev_noul", { state: "s", instructions: "q" }));
    assert.equal(noul.gated.action, "auto");
    const score = out(await callTool(URL_, TOKEN, "jev_score", { state: "s", instructions: "q", criteria: '["low","high"]' }));
    assert.equal(score.gated.action, "auto");
    const choice = out(await callTool(URL_, TOKEN, "jev_choice", {
      state: "s", instructions: "q", criteria: '{"a":"first option rubric","b":"second choice text"}',
    }));
    assert.equal(choice.gated.reason, "confidence 0.90 >= 0.75");
    assert.match(logs, /JEV_THRESHOLD_CHOICE ignored/);
  });

  console.log(`\n${passed} testes passaram`);
} catch (e) {
  console.error(e);
  console.error(logs.slice(-2000));
  process.exitCode = 1;
} finally {
  await stop();
}
