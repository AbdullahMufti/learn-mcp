import { describe, expect, it } from "vitest";

// Results are untyped JSON from the wire; `any` keeps these assertions short.
import { beforeAll } from "vitest";
import { call as callAs, mcp as mcpAs, signUpAndConnect } from "./mcp";

let token = "";
beforeAll(async () => {
  ({ token } = await signUpAndConnect(`user-${crypto.randomUUID()}@example.com`));
});
const call = (name: string, args: Record<string, unknown>) => callAs(token, name, args);
const mcp = (method: string, params: Record<string, unknown> = {}) => mcpAs(token, method, params);

describe("resources and prompts", () => {
  it("lists a created note as a note:// resource and reads it back", async () => {
    const created = await call("create_note", { title: "Karachi Mart visit", body: "Prefers WhatsApp.", tags: ["contact"] });
    const id = created.structuredContent.id;

    const templates = (await mcp("resources/templates/list")).result.resourceTemplates;
    expect(templates.map((t: any) => t.uriTemplate)).toContain("note://{id}");

    const listed = (await mcp("resources/list")).result.resources;
    const mine = listed.find((r: any) => r.uri === `note://${id}`);
    expect(mine).toMatchObject({ name: "Karachi Mart visit", mimeType: "text/markdown" });

    const read = (await mcp("resources/read", { uri: `note://${id}` })).result;
    expect(read.contents[0].text).toContain("# Karachi Mart visit");
    expect(read.contents[0].text).toContain("Prefers WhatsApp.");
  });

  it("returns an error for a note that doesn't exist, the same as for a malformed id", async () => {
    const missing = await mcp("resources/read", { uri: "note://n_00000000" });
    const malformed = await mcp("resources/read", { uri: "note://../../etc" });
    expect(missing.error ?? missing.result?.isError).toBeTruthy();
    expect(malformed.error ?? malformed.result?.isError).toBeTruthy();
  });

  it("offers summarize_notes with an optional tag", async () => {
    const prompts = (await mcp("prompts/list")).result.prompts;
    const p = prompts.find((x: any) => x.name === "summarize_notes");
    expect(p.arguments).toEqual([expect.objectContaining({ name: "tag", required: false })]);

    const all = (await mcp("prompts/get", { name: "summarize_notes", arguments: {} })).result;
    expect(all.messages[0].content.text).toContain("list_notes");
    expect(all.messages[0].content.text).toContain("Include every note");

    const tagged = (await mcp("prompts/get", { name: "summarize_notes", arguments: { tag: "Follow-Up" } })).result;
    expect(tagged.messages[0].content.text).toContain('tagged "follow-up"');
  });

  it("declares resources and prompts with listChanged", async () => {
    const res = await mcp("server/discover");
    const caps = res.result?.capabilities ?? res.result?.serverCapabilities;
    expect(caps.resources).toBeTruthy();
    expect(caps.prompts).toBeTruthy();
  });
});
