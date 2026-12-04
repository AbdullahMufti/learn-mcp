import { createMcpHandler } from "agents/mcp/server";
import { buildServer } from "./server";

// Created once per isolate. It holds no request data: for every request it
// calls the factory, which builds a brand-new McpServer just for that request.
const mcpHandler = createMcpHandler(() => buildServer(), { route: "/mcp" });

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/mcp") return mcpHandler(request, env, ctx);
    if (url.pathname === "/") {
      return new Response("learn-mcp step 01: the MCP endpoint is at /mcp\n", {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
