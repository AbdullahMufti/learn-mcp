import { describe, expect, it } from "vitest";

// Tool results are untyped JSON from the wire; `any` keeps these assertions short.
import { beforeAll } from "vitest";
import { call as callAs, mcp as mcpAs, signUpAndConnect } from "./mcp";

let token = "";
beforeAll(async () => {
  ({ token } = await signUpAndConnect(`user-${crypto.randomUUID()}@example.com`));
});
const call = (name: string, args: Record<string, unknown>) => callAs(token, name, args);
const mcp = (method: string, params: Record<string, unknown> = {}) => mcpAs(token, method, params);

describe("notes toolset", () => {
  it("lists the four notes tools and the admin tool with the right annotations", async () => {
    const { result } = await mcp("tools/list");
    const byName = Object.fromEntries(result.tools.map((t: any) => [t.name, t]));
    expect(Object.keys(byName).sort()).toEqual(["create_note", "delete_note", "get_note", "list_company_members", "list_notes"]);
    expect(byName.list_notes.annotations.readOnlyHint).toBe(true);
    expect(byName.get_note.annotations.readOnlyHint).toBe(true);
    expect(byName.delete_note.annotations.destructiveHint).toBe(true);
    expect(byName.create_note.annotations.readOnlyHint).toBe(false);
    for (const t of result.tools) expect(t.description.length).toBeGreaterThan(40);
  });

  it("creates, lists, reads and deletes a note through KV", async () => {
    const created = await call("create_note", { title: "Call with Al-Fatah", body: "Wants a price list.", tags: ["Pricing"] });
    expect(created.isError).toBeFalsy();
    const id = created.structuredContent.id;
    expect(id).toMatch(/^n_[0-9a-f]{8}$/);
    expect(created.structuredContent.tags).toEqual(["pricing"]);

    const listed = await call("list_notes", {});
    expect(listed.structuredContent.notes.map((n: any) => n.id)).toContain(id);

    const got = await call("get_note", { id });
    expect(got.structuredContent.body).toBe("Wants a price list.");

    const deleted = await call("delete_note", { id });
    expect(deleted.structuredContent).toEqual({ deleted: true, id, title: "Call with Al-Fatah" });

    const gone = await call("get_note", { id });
    expect(gone.isError).toBe(true);
    expect(gone.content[0].text).toMatch(/list_notes/);
  });

  it("returns recoverable errors the model can act on", async () => {
    const missing = await call("delete_note", { id: "n_00000000" });
    expect(missing.isError).toBe(true);
    expect(missing.content[0].text).toMatch(/nothing was deleted.*list_notes/);

    const badId = await call("get_note", { id: "42" });
    expect(badId.isError).toBe(true);
    expect(badId.content[0].text).toMatch(/n_3f9c1a2b/);

    const empty = await call("create_note", { title: "", body: "x" });
    expect(empty.isError).toBe(true);
  });

  it("paginates with a cursor", async () => {
    for (let i = 0; i < 3; i++) await call("create_note", { title: `Note ${i}`, body: "b" });
    const first = await call("list_notes", { limit: 2 });
    expect(first.structuredContent.notes).toHaveLength(2);
    expect(first.structuredContent.nextCursor).toBeTruthy();
    const second = await call("list_notes", { limit: 2, cursor: first.structuredContent.nextCursor });
    expect(second.structuredContent.notes.length).toBeGreaterThanOrEqual(1);
  });

  it("keeps 20 concurrent creates separate (no shared in-memory state)", async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => call("create_note", { title: `t-${i}`, body: `b-${i}` })),
    );
    const ids = new Set(results.map((r) => r.structuredContent.id));
    expect(ids.size).toBe(20);
    results.forEach((r, i) => expect(r.structuredContent.title).toBe(`t-${i}`));
  });
});
