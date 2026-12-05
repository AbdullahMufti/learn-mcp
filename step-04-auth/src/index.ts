import { env } from "cloudflare:workers";
import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler } from "agents/mcp/server";
import { createAuth } from "./auth";
import { consentPage, loginPage } from "./pages";
import { buildServer } from "./server";
import { resolveCaller, type Caller } from "./tenant";

// Better Auth is created on the first request, not at module load: it seeds
// its OAuth resource on startup, and Workers forbid I/O outside a request.
// The instance holds configuration only, never request data.
let authInstance: ReturnType<typeof createAuth> | undefined;
const getAuth = () => (authInstance ??= createAuth(env));

// The MCP handler builds a fresh server per request. The caller (user, company,
// role) reaches the factory through the request's authInfo, which this Worker
// sets only after the token has been verified and the membership re-checked.
const mcpHandler = createMcpHandler(
  ({ authInfo }) => {
    const caller = authInfo?.extra?.caller as Caller | undefined;
    if (!caller) throw new Error("MCP request reached the server without a verified caller");
    return buildServer(env, caller, () => mcpHandler.notify.resourcesChanged());
  },
  // Only the 2026-07-28 protocol: older clients that start with `initialize` are refused.
  { route: "/mcp", legacy: "reject" },
);

// Verifies the bearer token (signature, issuer, audience = this /mcp URL, expiry).
// No or bad token: 401 with a WWW-Authenticate header pointing at the
// protected-resource metadata, so Claude and ChatGPT start the sign-in flow.
const protectedMcp = (request: Request) => requireMcpAuth(getAuth(), async (req, claims) => {
  const caller = await resolveCaller(env.AUTH_DB, claims);
  if (!caller) {
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32001, message: "You are no longer a member of this company. Reconnect to choose another." } },
      { status: 403 },
    );
  }
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  return mcpHandler.fetch(req, {
    authInfo: { token, clientId: String(claims.azp ?? claims.client_id ?? ""), scopes: [], extra: { caller } },
  });
}, { resource: `${env.BETTER_AUTH_URL}/mcp` })(request);

const html = (body: string) =>
  new Response(body, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'",
    },
  });

export default {
  async fetch(request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/mcp") {
      if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
      return protectedMcp(request);
    }
    // Better Auth: sign-in, OAuth endpoints, JWKS, and the .well-known discovery documents.
    if (pathname.startsWith("/api/auth/") || pathname.startsWith("/.well-known/")) return getAuth().handler(request);
    if (pathname === "/login") return html(loginPage());
    if (pathname === "/consent") return html(consentPage());
    if (pathname === "/") {
      return new Response("learn-mcp step 04: the MCP endpoint is at /mcp (sign-in required)\n", {
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
