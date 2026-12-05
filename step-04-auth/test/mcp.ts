import { exports } from "cloudflare:workers";

// Test helpers: sign a user in through the real OAuth flow (DCR fallback,
// PKCE, /login, consent, token), then call /mcp with that user's token.
// Everything goes through the Worker's own fetch, exactly as a client would.

const BASE = "http://localhost";
const REDIRECT = "http://127.0.0.1:9999/callback";
const PROTOCOL = "2026-07-28";

const b64u = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function send(path: string, init: RequestInit & { cookies?: Map<string, string> } = {}) {
  const headers = new Headers(init.headers);
  headers.set("origin", BASE);
  if (init.cookies?.size) headers.set("cookie", [...init.cookies].map(([k, v]) => `${k}=${v}`).join("; "));
  const res = await exports.default.fetch(new Request(`${BASE}${path}`, { ...init, headers, redirect: "manual" }));
  for (const c of res.headers.getSetCookie()) {
    const [kv] = c.split(";");
    const i = kv.indexOf("=");
    init.cookies?.set(kv.slice(0, i), kv.slice(i + 1));
  }
  return res;
}

/** Signs up a new user through the full OAuth flow and returns their access token and claims. */
export async function signUpAndConnect(email: string) {
  const cookies = new Map<string, string>();
  const reg = await (
    await send("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ application_type: "native", client_name: "test", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", grant_types: ["authorization_code"], response_types: ["code"] }),
    })
  ).json<{ client_id: string }>();

  const verifier = b64u(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64u(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const q = new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: REDIRECT, scope: "openid profile email", state: "s", code_challenge: challenge, code_challenge_method: "S256", resource: `${BASE}/mcp` });
  const authz = await send(`/api/auth/oauth2/authorize?${q}`, { cookies, headers: { accept: "text/html" } });
  const loginUrl = authz.headers.get("location") ?? (await authz.json<{ url: string }>()).url;
  const oauthQuery = new URL(loginUrl, BASE).search.slice(1);

  const signUp = await send("/api/auth/sign-up/email", {
    method: "POST", cookies, headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: "correct-horse-battery", name: email.split("@")[0], oauth_query: oauthQuery }),
  });
  let next = (await signUp.json<{ url: string }>()).url;
  if (next.includes("/consent")) {
    const consent = await send("/api/auth/oauth2/consent", {
      method: "POST", cookies, headers: { "content-type": "application/json" },
      body: JSON.stringify({ accept: true, oauth_query: new URL(next, BASE).search.slice(1) }),
    });
    next = (await consent.json<{ url: string }>()).url;
  }
  const code = new URL(next).searchParams.get("code")!;
  const tok = await (
    await send("/api/auth/oauth2/token", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: reg.client_id, code_verifier: verifier, resource: `${BASE}/mcp` }),
    })
  ).json<{ access_token: string }>();
  const claims = JSON.parse(atob(tok.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { sub: string; org_id: string };
  return { token: tok.access_token, userId: claims.sub, orgId: claims.org_id };
}

let nextId = 1;
/** Sends one JSON-RPC request to /mcp the way a 2026-07-28 client does. Returns the raw Response. */
export async function mcpRaw(token: string | null, method: string, params: Record<string, unknown> = {}) {
  // Mcp-Name carries the tool or prompt name, or the resource URI.
  const name = typeof params.name === "string" ? params.name : typeof params.uri === "string" ? params.uri : undefined;
  return exports.default.fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      host: "localhost",
      "mcp-protocol-version": PROTOCOL,
      "mcp-method": method,
      ...(name ? { "mcp-name": name } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0", id: nextId++, method,
      params: { ...params, _meta: { "io.modelcontextprotocol/protocolVersion": PROTOCOL, "io.modelcontextprotocol/clientCapabilities": {}, "io.modelcontextprotocol/clientInfo": { name: "vitest", version: "1" } } },
    }),
  });
}

export async function mcp(token: string, method: string, params: Record<string, unknown> = {}) {
  const text = await (await mcpRaw(token, method, params)).text();
  // The handler may answer as plain JSON or as one SSE event; accept both.
  return JSON.parse(text.startsWith("{") ? text : text.split("\n").find((l) => l.startsWith("data:"))!.slice(5));
}

export const call = async (token: string, name: string, args: Record<string, unknown>) =>
  (await mcp(token, "tools/call", { name, arguments: args })).result;
