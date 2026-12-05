/**
 * Fetch transport for Client ID Metadata Documents (CIMD) on Cloudflare Workers.
 *
 * When Claude or ChatGPT connects, its client_id is an HTTPS URL such as
 * https://chatgpt.com/oauth/client.json, and our auth server fetches that
 * document. Better Auth asks the app to supply this fetch because the rules
 * depend on the runtime:
 *
 * - HTTPS only, no credentials in the URL, default port only.
 * - Never follow a redirect (301, 302, 303, 307, 308): a redirect could point
 *   the server at an address the document's owner doesn't control.
 * - Let 304 Not Modified through, because the CIMD plugin revalidates a
 *   cached document with If-None-Match.
 *
 * Workers' outbound fetch only reaches the public internet (it can't reach
 * private networks behind the Worker), which covers the private-address rule
 * that a Node server would have to enforce itself with DNS checks.
 */
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export async function fetchClientMetadataResource(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input.toString());
  if (url.protocol !== "https:") throw new Error(`Client metadata must be served over HTTPS: ${url.href}`);
  if (url.username || url.password) throw new Error("Client metadata URL must not contain credentials");
  if (url.port && url.port !== "443") throw new Error("Client metadata URL must use the default HTTPS port");

  const res = await fetch(url, { ...init, redirect: "manual" });
  if (REDIRECT_STATUSES.has(res.status)) {
    throw new Error(`Client metadata fetch was redirected (${res.status}); redirects are refused`);
  }
  return res;
}
