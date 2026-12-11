import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const GetTimeInput = z.object({
	timezone: z
		.string()
		.trim()
		.min(1)
		.max(64)
		.optional()
		.describe(
			"An IANA timezone name such as \"Asia/Karachi\" or \"America/New_York\". Leave it out for UTC.",
		),
});

const GetTimeOutput = z.object({
	timezone: z.string().describe("The IANA timezone the time is shown in."),
	iso: z.string().describe("The current instant as an ISO 8601 UTC timestamp."),
	formatted: z.string().describe("The current date and time in that timezone, for people to read."),
});

/** True if the runtime's Intl data knows this IANA timezone name. */
function isValidTimeZone(timeZone: string): boolean {
	try {
		new Intl.DateTimeFormat("en-US", { timeZone });
		return true;
	} catch {
		return false;
	}
}

export function registerGetTime(server: McpServer): void {
	server.registerTool(
		"get_time",
		{
			title: "Get the current time",
			description:
				"Returns the current date and time, in UTC or in a given IANA timezone. Use this when the user asks what time or date it is, here or in a city or region (convert the place to its IANA timezone, for example Lahore → Asia/Karachi).",
			inputSchema: GetTimeInput,
			outputSchema: GetTimeOutput,
			// It only reads the clock and changes nothing, so it is read-only.
			annotations: { readOnlyHint: true, openWorldHint: false },
		},
		({ timezone }) => {
			const timeZone = timezone ?? "UTC";

			// A recoverable error: isError tells the model the call failed, and the
			// message tells it how to retry, instead of throwing an opaque error.
			if (!isValidTimeZone(timeZone)) {
				return {
					isError: true,
					content: [
						{
							type: "text",
							text: `Unknown timezone "${timeZone}". Use an IANA name such as "Asia/Karachi", "Europe/London" or "UTC".`,
						},
					],
				};
			}

			// Read the clock inside the handler, on every call: a value computed at
			// module level would be shared, and frozen, across requests.
			const now = new Date();
			const formatted = new Intl.DateTimeFormat("en-US", {
				timeZone,
				dateStyle: "full",
				timeStyle: "long",
			}).format(now);
			const output = { timezone: timeZone, iso: now.toISOString(), formatted };

			return {
				content: [{ type: "text", text: `Current time in ${timeZone}: ${formatted}.` }],
				structuredContent: output,
			};
		},
	);
}
