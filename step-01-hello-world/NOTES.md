# Step 01 notes

**Live MCP URL:** https://learn-mcp-step-01.muftiabdullahmufti.workers.dev/mcp

## What this server is

A minimal remote MCP server on Cloudflare Workers, speaking Streamable HTTP at `/mcp`, with no auth. It has two read-only tools:

- `greet`: takes a required `name` (1–100 characters) and returns a greeting.
- `get_time`: takes an optional IANA `timezone` (UTC when left out) and returns the current time. An unknown timezone returns `isError: true` with a message telling the model how to retry.

Each tool returns a short text reply and `structuredContent` that matches its Zod `outputSchema`.

## How it stays stateless

- `src/index.ts` creates the `createMcpHandler` handler **once**, at module level. It holds only configuration.
- For every request the handler calls `createServer()` (`src/server.ts`), which builds a **new** `McpServer` and registers the tools. Nothing about a request is kept in module scope.
- `legacy: "stateless"` lets clients still on the older protocol (which sends `initialize`) connect, without keeping a session.

## Files

| File | What it does |
| --- | --- |
| `cloudflare.config.ts` | Worker name `learn-mcp-step-01`, entry point, `compatibilityDate` (UTC) |
| `src/index.ts` | Worker entry: the module-level handler, served at `/mcp` |
| `src/server.ts` | `createServer()`, the per-request factory |
| `src/tools/greet.ts`, `src/tools/get-time.ts` | One file per tool: Zod input/output schemas, description, annotations, handler |
| `test/stateless.test.ts` | Tests that run in the Workers runtime |
| `vite.config.ts`, `vitest.config.ts` | Cloudflare's Vite plugin (build) and Vitest plugin (tests) |

## Run, test and deploy

Run these from `step-01-hello-world/`.

```bash
npm install
npm run typecheck   # cf workers types && tsc
npm test -- --run   # Vitest in the Workers runtime
npm run dev         # local server at http://localhost:8787/mcp
npm run deploy      # cf deploy
```

**Inspect locally** while `npm run dev` is running:

```bash
npx @modelcontextprotocol/inspector@2.18.0
```

In the Inspector, choose the **Streamable HTTP** transport and enter `http://localhost:8787/mcp`. Then list the tools and call each one. A one-off call from the terminal looks like this:

```bash
npx @modelcontextprotocol/inspector@2.18.0 --cli http://localhost:8787/mcp --transport http --method tools/call --tool-name greet --tool-arg name=Ayesha
```

Raw requests on the 2026-07-28 protocol need an `MCP-Protocol-Version` header, an `Mcp-Method` header (plus `Mcp-Name` for `tools/call`) and a `_meta` envelope in `params` with `io.modelcontextprotocol/protocolVersion` and `io.modelcontextprotocol/clientCapabilities`. The server rejects a request without them.

## What the tests prove

1. `tools/list` returns exactly `greet` and `get_time`.
2. **20 concurrent `greet` calls (2026-07-28 protocol)** each get back their own name.
3. **20 concurrent `greet` calls on the older protocol** each get back their own name.
4. `get_time` works for `Asia/Karachi`.
5. `get_time` returns a recoverable error for `Mars/Base`.

**What breaks if the `McpServer` is created once at module level?** I tried it on purpose: `createServer()` handed back one shared server. Test 3 failed and the others still passed. On the older protocol, each request connects the server to its own transport, and `agents` refuses a server that is "still serving another request", so concurrent users get errors. On the 2026-07-28 protocol every request is self-contained, so with today's tools (which keep no state) nothing visibly leaked. But anything a tool later keeps on the server, such as the signed-in user from step 4, would then be shared by everyone in that isolate. A fresh server per request rules that out by design.

## Connect it to Claude and ChatGPT

I checked these steps against Anthropic's and OpenAI's docs on 2026-12-11. Both menus change, so check again if a label differs.

**Claude** (added once to your account; it then works in claude.ai, Claude Desktop and the mobile apps):

1. Open **Customize → Connectors** (claude.ai/customize/connectors).
2. Click **+ Add**, then **Add custom connector**.
3. Paste the live `/mcp` URL and click **Continue**. Check the name.
4. Under **Sign-in method**, choose **No sign-in**, then click **Add**.
5. In a new chat, click **+** (lower left) → **Connectors** and turn this connector on.

The Free plan allows one custom connector, so remove the previous step's connector first. On a paid plan, turn on only this step's connector in the chat.

**ChatGPT** (web only):

1. Open **Plugins** (chatgpt.com/plugins), click the plus button, then **Add custom MCP server**.
2. Enter a name, and under **Connection** enter the live `/mcp` URL as the **Server URL**.
3. Choose **No authentication**, accept the warning (**I understand and want to continue**) and click **Create as a plugin**.
4. Install the plugin. Then, in a chat, type `@` and pick it.

**Test prompts** (should make the model call `greet`):

- Claude: `Use the learn-mcp-step-01 connector to greet Ayesha, then tell me the time in Lahore.`
- ChatGPT: `@learn-mcp-step-01 Use the greet tool to greet Ayesha.`

## Practice questions

Practice: <!-- e.g. 1 B, 2 D, 3 A, … answered without AI before opening the answers -->

## Reflection

- **What I learned:** I learned that we can talk to servers by building an MCP server. This is a powerful technique, because AI can manage the servers, so even non-technical people can work with them.
- **What was hard, and how I got past it:** I have worked with servers before, but I am still getting my head around how the connection lets the server respond to a user's query.
- **What I will learn next on my own:** I plan to learn how to work with AutoCAD and build a mobile version where anyone can design CAD files with AI, for example a floor plan.
