// ⚠️ Deliberately bad. Not registered on the server: it exists only to compare
// with list_notes/get_note/create_note/delete_note. See DESIGN-COMPARISON.md.
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

export function registerBadNotesTool(server: McpServer, env: Env) {
  server.registerTool(
    "notes", // vague: one name for four different jobs
    {
      // no description: the model must guess what this does and when
      inputSchema: z.object({
        action: z.string(), // any string, not an enum of the real actions
        data: z.any(), // no shape, no limits, nothing for the model to follow
      }),
      // no annotations: the client can't tell that one action deletes data
    },
    async ({ action, data }) => {
      if (action === "del") await env.NOTES.delete(String(data));
      // errors are thrown, so the model gets an opaque failure it can't fix
      if (!["list", "get", "add", "del"].includes(action)) throw new Error("bad action");
      return { content: [{ type: "text", text: "ok" }] }; // no useful result either
    },
  );
}
