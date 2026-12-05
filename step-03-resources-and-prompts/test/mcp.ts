import { exports } from "cloudflare:workers";

const PROTOCOL = "2026-07-28";
let nextId = 1;

/** Sends one JSON-RPC request to /mcp the way a 2026-07-28 client does. */
export async function mcp(method: string, params: Record<string, unknown> = {}) {
  // Mcp-Name carries the tool or prompt name, or the resource URI.
  const name = typeof params.name === "string" ? params.name : typeof params.uri === "string" ? params.uri : undefined;
  const res = await exports.default.fetch("http://localhost/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      host: "localhost",
      "mcp-protocol-version": PROTOCOL,
      "mcp-method": method,
      ...(name ? { "mcp-name": name } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: nextId++,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": PROTOCOL,
          "io.modelcontextprotocol/clientCapabilities": {},
          "io.modelcontextprotocol/clientInfo": { name: "vitest", version: "1" },
        },
      },
    }),
  });
  const text = await res.text();
  // The handler may answer as plain JSON or as one SSE event; accept both.
  const json = text.startsWith("{") ? text : text.split("\n").find((l) => l.startsWith("data:"))!.slice(5);
  return JSON.parse(json);
}

export const call = async (name: string, args: Record<string, unknown>) =>
  (await mcp("tools/call", { name, arguments: args })).result;
