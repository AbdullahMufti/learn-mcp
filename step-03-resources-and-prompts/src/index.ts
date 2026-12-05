import { env } from "cloudflare:workers";
import { createMcpHandler } from "agents/mcp/server";
import { buildServer } from "./server";

// Created once per isolate. It holds no request data: for every request it
// calls the factory, which builds a brand-new McpServer just for that request.
// The factory reads the bindings (here the NOTES KV namespace) from
// cloudflare:workers. Bindings are handles to stores, not request data, so
// reading them here keeps the server stateless: the notes live in KV.
// Creating or deleting a note calls notify.resourcesChanged(), which reaches
// clients holding a subscriptions/listen stream open on this same handler.
const mcpHandler = createMcpHandler(() => buildServer(env, () => mcpHandler.notify.resourcesChanged()), {
  route: "/mcp",
});

export default {
  async fetch(request, workerEnv, ctx): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/mcp") return mcpHandler(request, workerEnv, ctx);
    if (url.pathname === "/") {
      return new Response("learn-mcp step 03: the MCP endpoint is at /mcp\n", {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
