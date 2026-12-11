import { McpServer } from "@modelcontextprotocol/server";
import { registerGetTime } from "./tools/get-time.ts";
import { registerGreet } from "./tools/greet.ts";

// Constants only: nothing about a request may live in module scope,
// because one Worker isolate serves many requests at once.
export const SERVER_NAME = "learn-mcp-step-01";
export const SERVER_VERSION = "0.1.0";

/**
 * The factory createMcpHandler calls on every request. It builds a brand-new
 * McpServer, so no tool state or request data can leak between requests.
 */
export function createServer(): McpServer {
	const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });

	registerGreet(server);
	registerGetTime(server);

	return server;
}
