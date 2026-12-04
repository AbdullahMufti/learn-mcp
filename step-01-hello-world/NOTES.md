# Step 01 notes: hello world MCP server

**Live MCP URL:** `https://learn-mcp-step-01.<your-subdomain>.workers.dev/mcp` _(fill in after `npm run deploy`)_

## What I built

A remote MCP server on Cloudflare Workers with two tools:

- `greet(name)`: returns a greeting. The name is a required string of 1 to 100 characters.
- `get_time(timezone?)`: returns the current date and time in an IANA timezone, or UTC if none is given. An unknown timezone comes back as an `isError` result that tells the model what to try instead, so it can correct itself.

## How it is put together

| File | What it does |
| --- | --- |
| `src/index.ts` | The Worker entry. Builds the MCP handler once per isolate and sends `/mcp` to it. `/` returns a short text hint; anything else is 404. |
| `src/server.ts` | `buildServer()` creates a new `McpServer` and registers both tools. The handler calls it for **every** request. |
| `wrangler.jsonc` | Worker name `learn-mcp-step-01`, entry point, compatibility date (UTC), logs on. No `nodejs_compat` flag, because it is on by default from 2026-08-04. |
| `tsconfig.json` | Type-checking only (`noEmit`), `moduleResolution: "bundler"`, `isolatedModules`, types from `wrangler types`. Wrangler bundles the code itself. |
| `test/stateless.test.ts` | Vitest tests that run inside the Workers runtime. |

### Why the server is built per request

The handler lives at module level because it holds no request data. The `McpServer` is created inside the factory because module-level objects live as long as the isolate, and one isolate serves many requests at once. If the server were shared, one request's state could leak into another's reply. The test that sends 20 concurrent `greet` calls with different names checks that each reply carries its own name.

The 2026-07-28 spec has no sessions and no `initialize` handshake: every request carries its protocol version and client capabilities in `_meta` (and in the `MCP-Protocol-Version` / `Mcp-Method` headers). The handler still answers older clients that send `initialize`.

## How to run it

```bash
npm install
npm run typecheck   # wrangler types && tsc
npm test            # 4 tests in the Workers runtime
npm run dev         # http://localhost:8787/mcp
npx @modelcontextprotocol/inspector   # then connect to http://localhost:8787/mcp (Streamable HTTP)
npx wrangler login && npm run deploy
```

## Connecting clients

- **Claude:** Customize → Connectors → Add custom connector → paste the live `/mcp` URL. Test prompt: "Use the greet tool to say hello to Abdullah."
- **ChatGPT:** Settings → Apps / Plugins (developer mode) → create a custom MCP server with the same URL, no auth. Test prompt: "@learn-mcp-step-01 greet Abdullah, then tell me the time in Asia/Karachi."

Screenshots: `claude.png`, `chatgpt.png` in this folder.

## Practice

Practice: _(write your 10 answers here before opening the answers)_

## Reflection

_(Write these three lines yourself.)_

- What I learned:
- What was hard and how I got past it:
- What I will learn next on my own:
