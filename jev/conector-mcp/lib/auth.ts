import { createHash, timingSafeEqual } from "node:crypto";

const MIN_TOKEN_LENGTH = 32;
const digest = (s: string) => createHash("sha256").update(s).digest();

/** Sem MCP_AUTH_TOKEN válido no servidor, ninguém entra. */
export function isAuthorized(req: Request): boolean {
  const expected = process.env.MCP_AUTH_TOKEN?.trim();
  if (!expected || expected.length < MIN_TOKEN_LENGTH) return false;
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "");
  return !!match && timingSafeEqual(digest(match[1]), digest(expected));
}
