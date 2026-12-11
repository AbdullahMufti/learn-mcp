import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server.ts";

// Created once per isolate. The handler holds only configuration, never request
// data: for each request it calls createServer() to build a fresh McpServer.
const handler = createMcpHandler(createServer, {
	route: "/mcp",
	// Clients still on the older protocol (which sends `initialize`) are answered
	// statelessly too, with no session kept. This is the default, made explicit.
	legacy: "stateless",
});

// Export an object with fetch, not the handler itself: a function default
// export would be treated as a WorkerEntrypoint class.
export default {
	fetch(request, env, ctx): Promise<Response> {
		return handler(request, env, ctx);
	},
} satisfies ExportedHandler;
