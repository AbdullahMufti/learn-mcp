import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const PROTOCOL = "2026-07-28";

/** Sends one JSON-RPC request to /mcp the way a 2026-07-28 client does. */
async function mcp(method: string, params: Record<string, unknown>, id: number, name?: string) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": PROTOCOL,
    "mcp-method": method,
    host: "localhost",
  };
  if (name) headers["mcp-name"] = name;
  const res = await exports.default.fetch("http://localhost/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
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

const callGreet = (name: string, id: number) =>
  mcp("tools/call", { name: "greet", arguments: { name } }, id, "greet");

describe("step 01 server", () => {
  it("lists greet and get_time", async () => {
    const body = await mcp("tools/list", {}, 1);
    expect(body.result.tools.map((t: { name: string }) => t.name).sort()).toEqual(["get_time", "greet"]);
  });

  it("keeps 20 concurrent greet calls separate", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `user-${i}`);
    const replies = await Promise.all(names.map((n, i) => callGreet(n, 100 + i)));
    replies.forEach((body, i) => {
      expect(body.id).toBe(100 + i);
      expect(body.result.content[0].text).toBe(`Hello, ${names[i]}! Welcome to Stockroom.`);
    });
  });

  it("returns a recoverable error for a bad timezone", async () => {
    const body = await mcp("tools/call", { name: "get_time", arguments: { timezone: "Mars/Base" } }, 2, "get_time");
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0].text).toMatch(/not a valid IANA timezone/);
  });

  it("rejects an empty name through the input schema", async () => {
    const body = await callGreet("", 3);
    expect(body.result.isError).toBe(true);
  });
});
