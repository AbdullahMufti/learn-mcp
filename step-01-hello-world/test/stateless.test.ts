import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

// Runs inside the Workers runtime (Cloudflare's Vitest plugin), so every request
// goes through the real Worker: the module-level handler and createServer().

const PROTOCOL_VERSION = "2026-07-28";
let nextId = 1;

/** Sends one MCP request the 2026-07-28 way: its own _meta envelope, no session. */
async function mcp(method: string, params: Record<string, unknown> = {}, name?: string) {
	const headers: Record<string, string> = {
		"Content-Type": "application/json",
		Accept: "application/json, text/event-stream",
		"MCP-Protocol-Version": PROTOCOL_VERSION,
		"Mcp-Method": method,
	};
	if (name) headers["Mcp-Name"] = name;

	const response = await exports.default.fetch("https://example.com/mcp", {
		method: "POST",
		headers,
		body: JSON.stringify({
			jsonrpc: "2.0",
			id: nextId++,
			method,
			params: {
				...params,
				_meta: {
					"io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
					"io.modelcontextprotocol/clientCapabilities": {},
				},
			},
		}),
	});
	return readJsonRpc(response);
}

/** The handler answers with JSON or a one-event SSE stream; accept both. */
async function readJsonRpc(response: Response) {
	expect(response.status).toBe(200);
	const text = await response.text();
	const json = text.startsWith("{") ? text : text.split("\n").find((l) => l.startsWith("data: "))!.slice(6);
	return JSON.parse(json);
}

function callTool(name: string, args: Record<string, unknown>) {
	return mcp("tools/call", { name, arguments: args }, name);
}

/**
 * Calls a tool the older (2025) way, with no per-request envelope. Clients that
 * have not moved to 2026-07-28 still do this, and legacy: "stateless" serves them.
 */
async function callToolLegacy(name: string, args: Record<string, unknown>) {
	const response = await exports.default.fetch("https://example.com/mcp", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
			"MCP-Protocol-Version": "2025-11-25",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id: nextId++,
			method: "tools/call",
			params: { name, arguments: args },
		}),
	});
	return readJsonRpc(response);
}

// `any`: these are raw JSON-RPC replies parsed from the wire; the assertions
// themselves check the shape, so a full type here would add nothing.
function expectOwnGreetings(replies: Array<{ result: any }>, names: string[]): void {
	replies.forEach((reply, i) => {
		const expected = `Hello, ${names[i]}! Welcome to Stockroom.`;
		expect(reply.result.isError).not.toBe(true);
		expect(reply.result.structuredContent.greeting).toBe(expected);
		expect(reply.result.content[0].text).toBe(expected);
	});
}

describe("stateless MCP server", () => {
	it("lists greet and get_time", async () => {
		const { result } = await mcp("tools/list");
		const names = result.tools.map((t: { name: string }) => t.name).sort();
		expect(names).toEqual(["get_time", "greet"]);
	});

	it("answers 20 concurrent greet calls, each with its own name", async () => {
		const names = Array.from({ length: 20 }, (_, i) => `User${i + 1}`);

		// All 20 start before any finishes, so shared state would show up here.
		const replies = await Promise.all(names.map((name) => callTool("greet", { name })));
		expectOwnGreetings(replies, names);
	});

	it("answers 20 concurrent older-protocol greet calls, each with its own name", async () => {
		const names = Array.from({ length: 20 }, (_, i) => `Legacy${i + 1}`);

		// On this path each request connects the server to its own transport, so a
		// server shared at module level is refused while another request still holds it.
		const replies = await Promise.all(names.map((name) => callToolLegacy("greet", { name })));
		expectOwnGreetings(replies, names);
	});

	it("returns the time in the requested timezone", async () => {
		const { result } = await callTool("get_time", { timezone: "Asia/Karachi" });
		expect(result.structuredContent.timezone).toBe("Asia/Karachi");
		expect(Number.isNaN(Date.parse(result.structuredContent.iso))).toBe(false);
	});

	it("gives a recoverable error for an unknown timezone", async () => {
		const { result } = await callTool("get_time", { timezone: "Mars/Base" });
		expect(result.isError).toBe(true);
		expect(result.content[0].text).toContain("IANA");
	});
});
