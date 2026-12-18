// Cliente mínimo de MCP (Streamable HTTP, sem sessão) para testes.
export async function rpc(url, token, method, params) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const text = await res.text();
  const data = text.match(/^data: (.*)$/m)?.[1] ?? text;
  let body = null;
  try {
    body = JSON.parse(data);
  } catch {}
  return { status: res.status, body, text };
}

export const callTool = (url, token, name, args) =>
  rpc(url, token, "tools/call", { name, arguments: args });
