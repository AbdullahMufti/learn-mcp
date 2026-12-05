import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchClientMetadataResource } from "../src/cimd-fetch";

const URL_OK = "https://chatgpt.com/oauth/client.json";
const stubFetch = (status: number, headers: Record<string, string> = {}) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(status === 304 || status >= 300 ? null : "{}", { status, headers }));

afterEach(() => vi.restoreAllMocks());

describe("Client ID Metadata Document fetch", () => {
  for (const status of [301, 302, 303, 307, 308]) {
    it(`refuses a ${status} redirect`, async () => {
      stubFetch(status, { location: "https://evil.example/client.json" });
      await expect(fetchClientMetadataResource(URL_OK)).rejects.toThrow(/redirect/i);
    });
  }

  it("lets 304 Not Modified through, so a cached document can be revalidated", async () => {
    stubFetch(304);
    const res = await fetchClientMetadataResource(URL_OK, { headers: { "if-none-match": '"abc"' } });
    expect(res.status).toBe(304);
  });

  it("asks fetch not to follow redirects itself", async () => {
    const spy = stubFetch(200);
    await fetchClientMetadataResource(URL_OK);
    expect(spy.mock.calls[0][1]?.redirect).toBe("manual");
  });

  it("refuses http, credentials and non-default ports before fetching", async () => {
    const spy = stubFetch(200);
    await expect(fetchClientMetadataResource("http://chatgpt.com/c.json")).rejects.toThrow(/HTTPS/);
    await expect(fetchClientMetadataResource("https://u:p@chatgpt.com/c.json")).rejects.toThrow(/credentials/);
    await expect(fetchClientMetadataResource("https://chatgpt.com:8443/c.json")).rejects.toThrow(/port/);
    expect(spy).not.toHaveBeenCalled();
  });
});
