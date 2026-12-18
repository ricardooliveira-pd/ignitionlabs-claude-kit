import { createMcpHandler } from "mcp-handler";
import { isAuthorized } from "@/lib/auth";
import { registerTools } from "@/lib/tools";

export const maxDuration = 60;

const MAX_BODY_BYTES = 512 * 1024;

const handler = createMcpHandler(registerTools, {
  serverInfo: { name: "jev", version: "0.1.0" },
});

const reply = (status: number, error: string, headers?: HeadersInit) =>
  Response.json({ error }, { status, headers });

async function guarded(req: Request): Promise<Response> {
  if (!isAuthorized(req)) {
    // Sem resource_metadata: o conector usa chave fixa, não OAuth.
    return reply(401, "unauthorized", { "WWW-Authenticate": "Bearer" });
  }
  if (req.method !== "POST") return handler(req);

  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return reply(413, "payload too large");
  }
  const body = await req.arrayBuffer();
  if (body.byteLength > MAX_BODY_BYTES) return reply(413, "payload too large");
  return handler(new Request(req.url, { method: "POST", headers: req.headers, body }));
}

export { guarded as GET, guarded as POST, guarded as DELETE };
