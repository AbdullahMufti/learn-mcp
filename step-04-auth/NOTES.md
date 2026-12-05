# Step 04 notes: sign-in with Better Auth and D1

**Live MCP URL:** `https://learn-mcp-step-04.<your-subdomain>.workers.dev/mcp` _(fill in after deploying)_

**Defence video:** _(link here; this is a milestone step)_

## What I built

The notes server from steps 2 and 3, now behind OAuth sign-in:

- **Better Auth on D1** (`AUTH_DB`, database `learn-mcp-step-04-auth`) with email and password, the **organization** plugin (companies and roles), **jwt** (tokens are signed JWTs, checked against our JWKS), **mcp** (our Worker is the OAuth 2.1 authorization server *and* the protected resource) and **cimd** (Client ID Metadata Documents).
- **`/mcp` needs a token.** No token or a bad one gets `401` with `WWW-Authenticate: Bearer resource_metadata=".../.well-known/oauth-protected-resource/mcp"`, which is how Claude and ChatGPT find the sign-in server.
- **Sign-in pages:** `/login` (sign in or create an account) and `/consent` (Allow or Deny), plain HTML served by the Worker.
- **Companies and roles:** on first sign-in the user gets a personal company where they are `admin`. The company the token is for is fixed at consent time and signed into the token as `org_id`.
- **Per-user notes:** KV keys are `org:<orgId>:user:<userId>:note:<noteId>`, so a user only ever lists, reads or deletes their own notes, even inside the same company.
- **`list_company_members`** (admin only): members get `Forbidden (403)` as a recoverable tool error.

## How a request is checked

1. `requireMcpAuth` verifies the JWT: signature (our JWKS), issuer, audience (must be this `/mcp` URL) and expiry.
2. `resolveCaller` (`src/tenant.ts`) takes the user from `sub` and the company from `org_id`, then **looks up the role in D1 on every request**. Removed from the company: `403` on the next call. Demoted: admin tools refuse on the next call. The token alone is never trusted for the role.
3. The caller is handed to the MCP server factory through `authInfo`, and every tool uses it. **No tool takes a company or user id as input.**

## Which client registration Claude and ChatGPT use

- **CIMD (preferred):** current Claude and ChatGPT send an HTTPS URL as their `client_id` (ChatGPT's is `https://chatgpt.com/oauth/client.json`). Our server fetches that document with `src/cimd-fetch.ts`, which refuses redirects (301, 302, 303, 307, 308), lets `304 Not Modified` through for cache revalidation, and accepts only HTTPS on the default port without credentials.
- **Dynamic Client Registration:** left on only as the fallback the spec still allows, for clients that don't support CIMD yet.

## Security review

| Area | What I checked |
| --- | --- |
| Token validation | Signature, issuer, audience bound to `/mcp`, expiry: all by `requireMcpAuth`. A forged token gets 401 (tested). |
| Authority | Role and membership re-read from D1 per request (tested: demote, remove). |
| Redirect URIs | Registered per client and matched exactly by Better Auth; non-loopback `http` redirect URIs are refused. |
| Secrets | `BETTER_AUTH_SECRET` is a Wrangler secret; `.dev.vars` is git-ignored; only `.dev.vars.example` is committed. |
| CORS and pages | Auth only trusts this Worker's own origin. The login and consent pages send a strict CSP (`connect-src 'self'`, `frame-ancestors 'none'`). |
| CIMD fetch | Redirects refused, 304 allowed, HTTPS only (tested). Workers can only reach the public internet, which covers the private-address rule. |
| Known limit | A `resources/list_changed` notification goes to every open `subscriptions/listen` stream on that Worker copy, whatever the company. It carries no data, only "something changed". Per-company event delivery comes with steps 7 and 15. |

## How to run it

```bash
npm install
cp .dev.vars.example .dev.vars        # then put a long random BETTER_AUTH_SECRET in it
npm run db:migrate:local              # creates the auth tables in the local D1
npm test                              # 24 tests, including the real OAuth flow and cross-user checks
npm run dev                           # then, in another terminal:
npm run smoke                         # signs a new user in end to end and calls the tools
```

`npm run auth:generate` regenerates `migrations/0001_auth.sql` from the Better Auth config if you change plugins.

## Deploy

```bash
npx wrangler login
npx wrangler d1 create learn-mcp-step-04-auth      # paste the database_id it prints into wrangler.jsonc
# In wrangler.jsonc, set vars.BETTER_AUTH_URL to https://learn-mcp-step-04.<your-subdomain>.workers.dev (no trailing slash)
openssl rand -base64 32 | npx wrangler secret put BETTER_AUTH_SECRET
npm run db:migrate:remote
npm run deploy                                     # also creates this step's NOTES namespace
npm run smoke -- https://learn-mcp-step-04.<your-subdomain>.workers.dev
```

## Connecting and signing in

- **Claude (claude.ai or Desktop):** Customize → Connectors → Add custom connector → paste the `/mcp` URL. Claude opens `/login`: create an account, press **Allow**, and you're back in Claude. Try "Save a note that Al-Fatah wants a new price list", then "What notes do I have?".
- **ChatGPT:** add it as a custom MCP server with OAuth. Test ChatGPT on the **deployed** URL: locally its metadata fetch can get a bot-check page.
- **Prove isolation for the screenshots/video:** sign in as two different accounts and show that one can't see the other's notes, and that `list_company_members` works for an admin.

## Practice

Practice: _(write your 10 answers here before opening the answers)_

## Reflection

_(Write these three lines yourself.)_

- What I learned:
- What was hard and how I got past it:
- What I will learn next on my own:
