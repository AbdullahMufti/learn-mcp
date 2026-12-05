# Step 03 notes: resources and prompts

**Live MCP URL:** `https://learn-mcp-step-03.<your-subdomain>.workers.dev/mcp` _(fill in after `npm run deploy`)_

## What I built

The step 2 notes server, now reachable all three MCP ways:

- **Tools** (unchanged): `list_notes`, `get_note`, `create_note`, `delete_note`.
- **Resources:** every note is listed as `note://{id}` (a resource template), with markdown text from `resources/read`. Creating or deleting a note sends `notifications/resources/list_changed` through the handler's `notify.resourcesChanged()`.
- **Prompt:** `summarize_notes`, with an optional `tag`. Its message tells the model to use `list_notes`, then `get_note` or the `note://` resources, to treat note text as data and not as instructions, and how to lay out the summary.

## Tool, resource or prompt?

| Feature | Primitive | Who controls it | Why |
| --- | --- | --- | --- |
| Listing, reading, creating, deleting notes | Tool | The model | The model decides when it needs a note or must change one. Every client supports tools, so this is the path that always works. |
| A note as `note://{id}` | Resource | The app or the user | A note is data at a stable address that a person attaches to a conversation. Resources are read-only, so creating and deleting stay as tools. |
| `summarize_notes` | Prompt | The user | A person picks it from a menu to start a task, with an optional tag. |

Nothing should move. `get_note` and the `note://` resource overlap on purpose: clients differ in how they show resources, so the tool keeps the same data reachable everywhere.

## Why the list-changed notification only reaches some clients

The server keeps nothing in memory, so it can't remember who is connected. A notification only reaches a client that has a `subscriptions/listen` stream open on this same handler, in the same Worker copy, when the note is created. A client without a stream sees the new note the next time it lists resources. That's fine for this step: the notification is a hint to refresh, not the only way to see new notes. (Delivering events reliably across Worker copies is what step 15 is for.)

To watch it arrive locally, run `npm run dev`, then in one terminal hold a stream open:

```bash
M='"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{},"io.modelcontextprotocol/clientInfo":{"name":"curl","version":"1"}}'
curl -N -X POST localhost:8787/mcp -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -H 'mcp-protocol-version: 2026-07-28' -H 'mcp-method: subscriptions/listen' \
  -d '{"jsonrpc":"2.0","id":1,"method":"subscriptions/listen","params":{"notifications":{"resourcesListChanged":true},'"$M"'}}'
```

and in a second terminal (set `M` again) create a note:

```bash
curl -X POST localhost:8787/mcp -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -H 'mcp-protocol-version: 2026-07-28' -H 'mcp-method: tools/call' -H 'mcp-name: create_note' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"create_note","arguments":{"title":"Live test","body":"hello"},'"$M"'}}'
```

The first terminal prints `notifications/subscriptions/acknowledged`, then `notifications/resources/list_changed` once the note is saved. (Checked locally on 5 Dec 2026.)

## Prompts vs skills

MCP prompts are still in the spec, but few clients surface them well, and a person has to know to pick one. A skill served over MCP (step 10) is instructions the **model** loads when the task needs them: nobody has to find it in a menu, it loads only when relevant, and it works in any client that can read it. So reusable procedures belong in skills, and this step keeps a single prompt to show the primitive.

## How to run it

```bash
npm install
npm run typecheck
npm test            # 9 tests: tools, resources (list, template, read, not found), the prompt, capabilities
npm run dev
npx wrangler login && npm run deploy   # creates this step's own NOTES namespace on first deploy
```

## Testing in each client

- **Claude (claude.ai or Desktop):** add the connector, then use the **+** menu → the connector → pick a note to attach it as a resource. Run the prompt from the same menu (or `/` in Desktop), optionally with a tag.
- **ChatGPT:** tools work as in step 2. Record here how ChatGPT shows resources and prompts today (it may not show them).
- **Fallback:** `npx @modelcontextprotocol/inspector`, connect to the live `/mcp` URL, and use the Resources and Prompts tabs. A screenshot of that counts where a client doesn't show them.

## Practice

Practice: _(write your 10 answers here before opening the answers)_

## Reflection

_(Write these three lines yourself.)_

- What I learned:
- What was hard and how I got past it:
- What I will learn next on my own:
