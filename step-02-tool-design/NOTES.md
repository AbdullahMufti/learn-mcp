# Step 02 notes: designing good tools

**Live MCP URL:** `https://learn-mcp-step-02.<your-subdomain>.workers.dev/mcp` _(fill in after `npm run deploy`)_

## What I built

The step 1 demo tools are replaced by a notes toolset for Stockroom's sales reps, stored in Workers KV (binding `NOTES`):

| Tool | What it does | Annotations |
| --- | --- | --- |
| `list_notes(limit?, cursor?)` | Lists notes as id, title and tags, one page at a time | `readOnlyHint` |
| `get_note(id)` | Reads one note in full | `readOnlyHint` |
| `create_note(title, body, tags?)` | Saves a new note and returns it with its id | not read-only, not destructive |
| `delete_note(id)` | Deletes one note permanently | `destructiveHint`, `idempotentHint` |

Every tool returns a short text summary **and** `structuredContent` that matches its `outputSchema`. A missing note or a malformed id comes back as an `isError` result that tells the model what to do next, never as a thrown error. `DESIGN-COMPARISON.md` compares these tools with a deliberately bad one in `src/bad-design.ts`.

## Choices I made

- **KV, not memory.** A Worker can be any of many copies, and each copy can be evicted at any time, so a note kept in memory would vanish or appear only to some requests. KV is shared by every copy.
- **Summaries in KV metadata.** `list_notes` reads titles and tags from each key's metadata, so listing doesn't fetch every note body.
- **Ids have a fixed shape** (`n_` plus 8 hex characters), so a made-up id is rejected by the schema with a hint before KV is touched.
- **Bindings from `cloudflare:workers`.** The handler's factory doesn't get `env`, so `src/index.ts` imports `env` from `cloudflare:workers`. A binding is a handle to the store, not request data, so the server is still built fresh per request and keeps nothing in memory.

## How to run it

```bash
npm install
npm run typecheck
npm test            # 5 tests in the Workers runtime (KV is simulated locally)
npm run dev         # http://localhost:8787/mcp, with a local KV store
npx wrangler login
npm run deploy      # Wrangler creates the NOTES namespace on the first deploy and writes its id into wrangler.jsonc
```

If your Wrangler version doesn't create the namespace on deploy, run `npx wrangler kv namespace create learn-mcp-step-02-notes` and paste the `id` it prints into the `kv_namespaces` entry in `wrangler.jsonc`. Commit `wrangler.jsonc` after the id is written: a namespace id is not a secret.

## Tool-choice prompts (Claude and ChatGPT)

Each should make the model pick the tool in brackets without being told its name:

1. "Remember that Al-Fatah Traders wants a new price list by Friday." (`create_note`)
2. "What notes do I have so far?" (`list_notes`)
3. "Open the note about Al-Fatah and tell me what they wanted." (`list_notes`, then `get_note`)
4. "Jot down that Hashim from Karachi Mart prefers WhatsApp, tag it contact." (`create_note` with a tag)
5. "That Al-Fatah note is done now, remove it." (`list_notes`, then `delete_note`; Claude should ask before deleting)

Screenshots: `claude.png` and `chatgpt.png` in this folder, showing the right notes tool being chosen.

## Practice

Practice: _(write your 10 answers here before opening the answers)_

## Reflection

_(Write these three lines yourself.)_

- What I learned:
- What was hard and how I got past it:
- What I will learn next on my own:
