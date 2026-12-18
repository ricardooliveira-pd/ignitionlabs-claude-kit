// Cliente da API System One da TypeSafe e regras das ferramentas.
// Gate e lint portados do plugin claude-jev (MIT, OpenJev Contributors).

const API_URL = "https://api.typesafe.ai/v1/systemone";
const DEFAULT_MODEL = "jev-latest";
const TIMEOUT_MS = 15_000;
const MAX_RETRIES = 2;

export const LIMITS = {
  state: 60_000,
  instructions: 4_000,
  criteria: 20_000,
  choiceOptions: 32,
  scoreLevels: 10, // máximo aceito pela API
} as const;

/** Mensagem segura para devolver ao cliente. */
export class JevError extends Error {}

export type Question = {
  type: "choice" | "noul" | "score";
  instructions: string;
  criteria?: unknown;
};

export type Answer = {
  type: string;
  choice?: string;
  noul?: number;
  score?: number;
  confidence?: number;
  probabilities?: Record<string, number>;
  legend?: Record<string, unknown>;
};

// Limiares do gate. Os padrões são os do plugin claude-jev; ajustáveis por variável de ambiente.
const THRESHOLDS = {
  choice: { env: "JEV_THRESHOLD_CHOICE", default: 0.75, min: 0 },
  // A confiança do noul é max(p, 1-p), nunca abaixo de 0,5.
  noul: { env: "JEV_THRESHOLD_NOUL", default: 0.75, min: 0.5 },
  score: { env: "JEV_THRESHOLD_SCORE", default: 0.65, min: 0 },
} as const;

/** Valor inválido ou fora da faixa cai no padrão, com aviso no log. */
export function threshold(type: keyof typeof THRESHOLDS): number {
  const { env, default: fallback, min } = THRESHOLDS[type];
  const raw = process.env[env]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (value >= min && value <= 1) return value;
  console.warn(`[jev-mcp] ${env} ignored: expected a number from ${min} to 1; using ${fallback}`);
  return fallback;
}

export function gateChoice(confidence: number) {
  const t = threshold("choice");
  return confidence >= t
    ? { action: "auto", reason: `confidence ${confidence.toFixed(2)} >= ${t}` }
    : { action: "escalate", reason: `confidence ${confidence.toFixed(2)} < ${t} — escalate to LLM/human for rationale` };
}

export function gateNoul(noul: number) {
  const t = threshold("noul");
  const conf = Math.max(noul, 1 - noul);
  return conf >= t
    ? { action: "auto", reason: `noul ${noul.toFixed(2)} (conf ${conf.toFixed(2)}) >= ${t}` }
    : { action: "escalate", reason: `noul ${noul.toFixed(2)} (conf ${conf.toFixed(2)}) < ${t} — ambiguous, ask LLM/human` };
}

export function gateScore(confidence: number) {
  const t = threshold("score");
  return confidence >= t
    ? { action: "auto", reason: `score conf ${confidence.toFixed(2)} >= ${t}` }
    : { action: "escalate", reason: `score conf ${confidence.toFixed(2)} < ${t} — low certainty rubric` };
}

function parseJson(input: string): unknown {
  try {
    return JSON.parse(input);
  } catch {
    throw new JevError("criteria is not valid JSON");
  }
}

export function parseChoiceCriteria(input: string): Record<string, string | null> {
  const parsed = parseJson(input);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new JevError("criteria must be JSON object");
  }
  const entries = Object.entries(parsed);
  if (entries.length < 2) throw new JevError("choice requires at least 2 options");
  if (entries.length > LIMITS.choiceOptions) {
    throw new JevError(`choice supports at most ${LIMITS.choiceOptions} options`);
  }
  for (const [key, desc] of entries) {
    if (!key.trim()) throw new JevError("option keys must be non-empty");
    if (desc !== null && typeof desc !== "string") {
      throw new JevError(`option "${key}": description must be a string or null`);
    }
  }
  return parsed as Record<string, string | null>;
}

export function parseScoreLevels(input: string): string[] {
  const parsed = parseJson(input);
  if (!Array.isArray(parsed) || parsed.length < 2) {
    throw new JevError("score criteria must be an array with at least 2 levels");
  }
  if (parsed.length > LIMITS.scoreLevels) {
    throw new JevError(`score supports at most ${LIMITS.scoreLevels} levels`);
  }
  if (!parsed.every((l) => typeof l === "string" && l.trim())) {
    throw new JevError("score levels must be non-empty strings");
  }
  return parsed as string[];
}

export function lintChoiceCriteria(criteria: Record<string, string | null>): string[] {
  const warnings: string[] = [];
  for (const [opt, desc] of Object.entries(criteria)) {
    if (desc === null) continue;
    const d = desc.trim();
    if (d.length < 12) warnings.push(`option "${opt}" description too short (${d.length} chars) — add a rubric sentence`);
    if (d.length > 2000) warnings.push(`option "${opt}" description too long — trim to <500 chars`);
  }
  const opts = Object.keys(criteria);
  const words = (s: string | null) => new Set((s ?? "").toLowerCase().split(/\W+/).filter(Boolean));
  for (let i = 0; i < opts.length; i++) {
    for (let j = i + 1; j < opts.length; j++) {
      const a = words(criteria[opts[i]]);
      const b = words(criteria[opts[j]]);
      const inter = [...a].filter((x) => b.has(x)).length;
      const union = new Set([...a, ...b]).size;
      const jacc = union ? inter / union : 0;
      if (jacc > 0.6 && a.size > 3) {
        warnings.push(`options "${opts[i]}"/"${opts[j]}" descriptions overlap (Jaccard ${jacc.toFixed(2)}) — differentiate rubrics`);
      }
    }
  }
  return warnings;
}

export function lintScoreLevels(levels: string[]): string[] {
  const unique = new Set(levels.map((s) => s.trim().toLowerCase()));
  return unique.size === levels.length ? [] : ["score levels must be distinct"];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Uma pergunta por chamada. Nunca registra state, instructions nem a chave. */
export async function ask(state: string, question: Question, model?: string) {
  const apiKey = process.env.TYPESAFE_API_KEY?.trim();
  if (!apiKey) throw new JevError("Server is missing TYPESAFE_API_KEY");

  const body = JSON.stringify({ model: model || DEFAULT_MODEL, state, questions: { q: question } });

  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
    } catch (e) {
      if (attempt < MAX_RETRIES) {
        await sleep(250 * 2 ** attempt);
        continue;
      }
      const timedOut = e instanceof Error && e.name === "TimeoutError";
      throw new JevError(timedOut ? `Jev API timeout after ${TIMEOUT_MS}ms` : "Jev API unreachable");
    }

    if (!res.ok) {
      if ((res.status === 429 || res.status >= 500) && attempt < MAX_RETRIES) {
        await sleep(250 * 2 ** attempt + Math.random() * 150);
        continue;
      }
      const detail = (await res.text().catch(() => "")).replaceAll(apiKey, "[redacted]").slice(0, 800);
      throw new JevError(`Jev API ${res.status}: ${detail}`);
    }

    const json = (await res.json().catch(() => null)) as
      | { model: string; answers?: Record<string, Answer>; usage?: unknown }
      | null;
    const answer = json?.answers?.q;
    if (!json || !answer) throw new JevError("Jev API: invalid response shape (missing answers)");
    return { model: json.model, answer, usage: json.usage };
  }
}
