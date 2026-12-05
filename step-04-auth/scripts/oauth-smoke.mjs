// End-to-end check of the sign-in flow against a running server, the way an
// MCP client does it: register (DCR fallback), authorize with PKCE, sign up on
// /login, consent, exchange the code, then call /mcp with the token.
// Usage: node scripts/oauth-smoke.mjs [baseUrl] [email]
import { createHash, randomBytes } from "node:crypto";

const base = process.argv[2] ?? "http://localhost:8787";
const email = process.argv[3] ?? `smoke-${Date.now()}@example.com`;
const password = "correct-horse-battery";
const redirect = "http://127.0.0.1:9999/callback";
const b64u = (b) => Buffer.from(b).toString("base64url");
const jar = new Map();
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
async function req(url, init = {}) {
  const res = await fetch(url, { ...init, redirect: "manual", headers: { ...(init.headers ?? {}), cookie: cookieHeader(), origin: base } });
  for (const c of res.headers.getSetCookie?.() ?? []) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
  return res;
}

const reg = await (await req(`${base}/api/auth/oauth2/register`, {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ application_type: "native", client_name: "smoke", redirect_uris: [redirect], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] }),
})).json();
if (!reg.client_id) throw new Error("register failed: " + JSON.stringify(reg));

const verifier = b64u(randomBytes(32));
const challenge = b64u(createHash("sha256").update(verifier).digest());
const auth = new URL(`${base}/api/auth/oauth2/authorize`);
Object.entries({ response_type: "code", client_id: reg.client_id, redirect_uri: redirect, scope: "openid profile email offline_access", state: "s1", code_challenge: challenge, code_challenge_method: "S256", resource: `${base}/mcp` }).forEach(([k, v]) => auth.searchParams.set(k, v));
let res = await req(auth, { headers: { accept: "text/html" } });
let loc = res.headers.get("location");
if (!loc && res.status === 200) { const j = await res.clone().json().catch(() => null); loc = j?.url ?? j?.uri; if (!loc) console.log("authorize body:", (await res.text()).slice(0, 300)); }
if (!loc?.includes("/login")) throw new Error(`expected redirect to /login, got ${res.status} ${loc}`);
const oauthQuery = new URL(loc, base).search.slice(1);

const post = async (path, body) => {
  const r = await req(`${base}/api/auth${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, oauth_query: oauthQuery }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${path} ${r.status} ${JSON.stringify(j)}`);
  return j;
};
let step = await post("/sign-up/email", { email, password, name: email.split("@")[0] });
let next = step.url;
if (next.includes("/consent")) {
  const consentQuery = new URL(next, base).search.slice(1);
  const r = await req(`${base}/api/auth/oauth2/consent`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ accept: true, oauth_query: consentQuery }) });
  const j = await r.json();
  if (!r.ok) throw new Error("consent " + JSON.stringify(j));
  next = j.url;
}
const code = new URL(next).searchParams.get("code");
if (!code) throw new Error("no code in " + next);

const tok = await (await req(`${base}/api/auth/oauth2/token`, {
  method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirect, client_id: reg.client_id, code_verifier: verifier, resource: `${base}/mcp` }),
})).json();
if (!tok.access_token) throw new Error("token " + JSON.stringify(tok));
const claims = JSON.parse(Buffer.from(tok.access_token.split(".")[1], "base64url"));
console.log("token claims:", { sub: claims.sub, org_id: claims.org_id, aud: claims.aud });

const M = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {}, "io.modelcontextprotocol/clientInfo": { name: "smoke", version: "1" } };
let id = 1;
async function mcp(method, params = {}) {
  const name = params.name ?? params.uri;
  const r = await fetch(`${base}/mcp`, { method: "POST", headers: { authorization: `Bearer ${tok.access_token}`, "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2026-07-28", "mcp-method": method, ...(name ? { "mcp-name": name } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: id++, method, params: { ...params, _meta: M } }) });
  const t = await r.text();
  return JSON.parse(t.startsWith("{") ? t : t.split("\n").find((l) => l.startsWith("data:")).slice(5));
}
const tools = (await mcp("tools/list")).result.tools.map((t) => t.name);
console.log("tools:", tools.join(", "));
const created = (await mcp("tools/call", { name: "create_note", arguments: { title: "Smoke", body: "hello" } })).result;
console.log("create_note:", created.content[0].text);
const members = (await mcp("tools/call", { name: "list_company_members", arguments: {} })).result;
console.log("list_company_members:", members.content[0].text.split("\n")[0]);
console.log(JSON.stringify({ ok: true, token: tok.access_token, email }));
