// Um exemplo real de cada ferramenta contra um servidor publicado.
// Uso: MCP_URL=https://…/api/mcp MCP_AUTH_TOKEN=… npm run smoke
import { callTool } from "./client.mjs";

const { MCP_URL, MCP_AUTH_TOKEN } = process.env;
if (!MCP_URL || !MCP_AUTH_TOKEN) {
  console.error("Defina MCP_URL e MCP_AUTH_TOKEN.");
  process.exit(1);
}

const ticket = "Fui cobrado duas vezes na assinatura este mês e preciso do estorno hoje.";

const examples = [
  ["jev_choice", {
    state: ticket,
    instructions: "Which team should handle this ticket?",
    criteria: JSON.stringify({
      billing: "Charges, invoices, refunds and payment problems",
      technical: "Bugs, errors, outages and login failures",
      sales: "Questions about buying or upgrading a plan",
    }),
  }],
  ["jev_noul", { state: ticket, instructions: "Is the customer asking for a refund?" }],
  ["jev_score", {
    state: ticket,
    instructions: "How urgent is this ticket?",
    criteria: JSON.stringify(["Can wait", "Needs attention this week", "Needs attention today"]),
  }],
];

for (const [name, args] of examples) {
  const res = await callTool(MCP_URL, MCP_AUTH_TOKEN, name, args);
  console.log(`\n=== ${name} (HTTP ${res.status})`);
  console.log(res.body?.result?.content?.[0]?.text ?? res.text);
}
