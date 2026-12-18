import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  JevError,
  LIMITS,
  ask,
  gateChoice,
  gateNoul,
  gateScore,
  lintChoiceCriteria,
  lintScoreLevels,
  parseChoiceCriteria,
  parseScoreLevels,
} from "./jev";

const state = z
  .string()
  .max(LIMITS.state, `state too large (max ${LIMITS.state} chars). Trim context.`)
  .refine((s) => s.trim().length > 0, "state must be a non-empty string")
  .describe("State to decide on — ticket, transcript, JSON, diff, etc.");

const instructions = z
  .string()
  .max(LIMITS.instructions)
  .refine((s) => s.trim().length > 0, "instructions must be a non-empty string");

const criteria = z.string().max(LIMITS.criteria);

const model = z
  .string()
  .max(40)
  .regex(/^jev-[a-z0-9.-]+$/, "model must look like jev-latest")
  .optional()
  .describe("Override model (default jev-latest)");

async function run(tool: string, work: () => Promise<{ gated: { action: string } } & Record<string, unknown>>) {
  const started = Date.now();
  try {
    const result = await work();
    console.log(`[jev-mcp] ${tool} ok ${Date.now() - started}ms gated=${result.gated.action}`);
    return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
  } catch (e) {
    const error = e instanceof JevError ? e.message : "Internal error";
    console.error(`[jev-mcp] ${tool} failed ${Date.now() - started}ms`);
    return {
      content: [{ type: "text" as const, text: JSON.stringify({ ok: false, error }, null, 2) }],
      isError: true,
    };
  }
}

const annotations = { readOnlyHint: true };

export function registerTools(server: McpServer) {
  server.registerTool(
    "jev_choice",
    {
      title: "Jev Choice",
      description:
        "Typed Choice via live Jev (System One). Use instead of free text when the answer is one of a defined set of options. Returns {choice, probabilities, confidence, gated}. `gated.action` is auto or escalate (threshold shown in `gated.reason`).",
      inputSchema: z.object({
        state,
        instructions: instructions.describe("One well-scoped question, e.g. 'Route to team'"),
        criteria: criteria.describe(`JSON object option->description, e.g. '{"billing":"pay","tech":"bug"}'`),
        model,
      }),
      annotations,
    },
    async (args) =>
      run("jev_choice", async () => {
        const options = parseChoiceCriteria(args.criteria);
        const warnings = lintChoiceCriteria(options);
        const res = await ask(args.state, { type: "choice", instructions: args.instructions, criteria: options }, args.model);
        const a = res.answer;
        return {
          model: res.model,
          choice: a.choice,
          probabilities: a.probabilities,
          confidence: a.confidence,
          gated: gateChoice(a.confidence ?? 0),
          warnings: warnings.length ? warnings : undefined,
          usage: res.usage,
        };
      }),
  );

  server.registerTool(
    "jev_noul",
    {
      title: "Jev Noul",
      description: "Typed Noul (yes/no) via live Jev. Returns {noul 0..1, is_yes, confidence, gated}.",
      inputSchema: z.object({
        state,
        instructions: instructions.describe("Yes/no question"),
        true_desc: z.string().max(LIMITS.instructions).optional(),
        false_desc: z.string().max(LIMITS.instructions).optional(),
        model,
      }),
      annotations,
    },
    async (args) =>
      run("jev_noul", async () => {
        const desc =
          args.true_desc || args.false_desc ? { true: args.true_desc, false: args.false_desc } : undefined;
        const res = await ask(args.state, { type: "noul", instructions: args.instructions, criteria: desc }, args.model);
        const noul = res.answer.noul ?? 0.5;
        return {
          model: res.model,
          noul,
          is_yes: noul > 0.5,
          confidence: Math.max(noul, 1 - noul),
          gated: gateNoul(noul),
          usage: res.usage,
        };
      }),
  );

  server.registerTool(
    "jev_score",
    {
      title: "Jev Score",
      description: "Typed Score via live Jev. Returns {score, probabilities, confidence, legend, gated}.",
      inputSchema: z.object({
        state,
        instructions,
        criteria: criteria.describe(`JSON array of levels, lowest first, e.g. '["low","medium","high"]'`),
        model,
      }),
      annotations,
    },
    async (args) =>
      run("jev_score", async () => {
        const levels = parseScoreLevels(args.criteria);
        const warnings = lintScoreLevels(levels);
        const res = await ask(args.state, { type: "score", instructions: args.instructions, criteria: levels }, args.model);
        const a = res.answer;
        return {
          model: res.model,
          score: a.score,
          probabilities: a.probabilities,
          confidence: a.confidence,
          legend: a.legend,
          gated: gateScore(a.confidence ?? 0),
          warnings: warnings.length ? warnings : undefined,
          usage: res.usage,
        };
      }),
  );
}
