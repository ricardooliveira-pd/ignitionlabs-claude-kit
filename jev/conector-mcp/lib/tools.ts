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

const COMMON =
  "Jev judges, it does not write: use it to select, filter, rank or route, never to generate text. " +
  "Put the item being judged inside the question, never as an index into `state` " +
  "(index lookups failed in tests: 2/10 vs 10/10 with the item embedded). Keep shared context in `state`. " +
  "To pick or rank among candidates, one jev_choice with each candidate's text as an option is cheapest; " +
  "use one jev_noul per item only when each item needs its own verdict. With many items, filter locally first and send only 15-30 candidates. " +
  "One criterion per call. Pass a pinned `model` (e.g. jev-1.14.0) when results must be reproducible. " +
  "Act alone only when `gated.action` is auto; on escalate, decide yourself or ask the user. " +
  "Never send personal data of third parties.";

export function registerTools(server: McpServer) {
  server.registerTool(
    "jev_choice",
    {
      title: "Jev Choice",
      description:
        "Typed Choice via live Jev (System One): pick one of a closed set of options. Returns {choice, probabilities, confidence, gated}. " +
        "Options must not overlap; describe each as what it is + when it applies + when it does not. " +
        "Confidence depends on the number of options (0.75 needs p=0.875 with 2 options, 0.775 with 10). " +
        COMMON,
      inputSchema: z.object({
        state,
        instructions: instructions.describe("One well-scoped question that includes the item being judged, e.g. 'Which team should handle this ticket: <ticket text>'"),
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
      description:
        "Typed Noul via live Jev: probability that a statement is true. Returns {noul 0..1, is_yes, confidence, gated}. " +
        "Ask exactly one condition; split compound questions into separate calls (a combined 'essential and not narration' question let noise through, two separate ones fixed it). " +
        "Use true_desc/false_desc with concrete examples, in every language the content uses, and say 'judge the content, not the language'. " +
        "Yes/no about structural attributes of images proved unreliable in tests: validate before trusting. " +
        COMMON,
      inputSchema: z.object({
        state,
        instructions: instructions.describe("One yes/no question that includes the item being judged"),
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
      description:
        "Typed Score via live Jev: place the state on an ordered scale. Returns {score, probabilities, confidence, legend, gated}. " +
        "`score` is 0-indexed (add 1 to show 1..N). Use descriptive levels, lowest first, not bare numbers. " +
        "Repeated measurements of the same thing varied about ±0.1: compare averages of 3+ runs and treat smaller differences as noise. " +
        COMMON,
      inputSchema: z.object({
        state,
        instructions: instructions.describe("What to rate, including the item being judged"),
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
