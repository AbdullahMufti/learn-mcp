import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

/**
 * Builds a fresh McpServer for one request. Called by the handler's factory,
 * so nothing here outlives the request it answers.
 */
export function buildServer(): McpServer {
  const server = new McpServer({ name: "learn-mcp-step-01", version: "1.0.0" });

  server.registerTool(
    "greet",
    {
      title: "Greet someone",
      description:
        "Say hello to a person by name. Use this when the user asks you to greet or welcome someone. Not for telling the time.",
      inputSchema: z.object({
        name: z.string().trim().min(1).max(100).describe("The person's name, for example 'Ayesha'"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ name }) => ({
      content: [{ type: "text", text: `Hello, ${name}! Welcome to Stockroom.` }],
    }),
  );

  server.registerTool(
    "get_time",
    {
      title: "Get the current time",
      description:
        "Get the current date and time, optionally in a specific IANA timezone such as 'Asia/Karachi'. Use this when the user asks what time or date it is anywhere. Defaults to UTC.",
      inputSchema: z.object({
        timezone: z
          .string()
          .optional()
          .describe("IANA timezone name, for example 'Asia/Karachi' or 'Europe/London'. Omit for UTC."),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ timezone }) => {
      const tz = timezone ?? "UTC";
      try {
        const time = new Intl.DateTimeFormat("en-GB", {
          dateStyle: "full",
          timeStyle: "long",
          timeZone: tz,
        }).format(new Date());
        return { content: [{ type: "text", text: `It is ${time} (${tz}).` }] };
      } catch {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `"${tz}" is not a valid IANA timezone. Try a name like "Asia/Karachi" or "America/New_York", or omit it for UTC.`,
            },
          ],
        };
      }
    },
  );

  return server;
}
