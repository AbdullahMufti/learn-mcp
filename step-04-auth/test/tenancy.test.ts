import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { listNotes } from "../src/notes";
import { call, mcpRaw, signUpAndConnect } from "./mcp";

// Results are untyped JSON from the wire; `any` keeps these assertions short.

const newUser = () => signUpAndConnect(`user-${crypto.randomUUID()}@example.com`);

describe("sign-in and tenant isolation", () => {
  it("refuses /mcp without a token, with a challenge that points at the discovery metadata", async () => {
    const res = await mcpRaw(null, "tools/list");
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toMatch(/resource_metadata=".*\/\.well-known\/oauth-protected-resource/);
  });

  it("refuses a forged token", async () => {
    const res = await mcpRaw("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4Iiwib3JnX2lkIjoieSJ9.c2lnbmF0dXJl", "tools/list");
    expect(res.status).toBe(401);
  });

  it("gives each new user a personal company where they are admin", async () => {
    const a = await newUser();
    expect(a.orgId).toBeTruthy();
    const row = await env.AUTH_DB.prepare("SELECT role FROM member WHERE userId = ? AND organizationId = ?").bind(a.userId, a.orgId).first<{ role: string }>();
    expect(row?.role).toBe("admin");
  });

  it("never shows one user's notes to another user", async () => {
    const a = await newUser();
    const b = await newUser();
    const created = await call(a.token, "create_note", { title: "A's secret", body: "only for A" });
    const id = created.structuredContent.id;

    const bList = await call(b.token, "list_notes", {});
    expect(bList.structuredContent.notes.map((n: any) => n.id)).not.toContain(id);
    const bGet = await call(b.token, "get_note", { id });
    expect(bGet.isError).toBe(true);
    const bDelete = await call(b.token, "delete_note", { id });
    expect(bDelete.isError).toBe(true);

    // A's note is untouched by B's delete attempt.
    const aGet = await call(a.token, "get_note", { id });
    expect(aGet.structuredContent.body).toBe("only for A");
  });

  it("keeps notes per user even inside the same company (KV prefix)", async () => {
    const a = await newUser();
    await call(a.token, "create_note", { title: "mine", body: "x" });
    const sameCompanyOtherUser = await listNotes(env.NOTES, { orgId: a.orgId, userId: "someone-else" }, { limit: 50 });
    expect(sameCompanyOtherUser.notes).toEqual([]);
    const keys = await env.NOTES.list({ prefix: `org:${a.orgId}:user:${a.userId}:note:` });
    expect(keys.keys.length).toBe(1);
  });

  it("lets an admin list members, and refuses a member with a 403-style error", async () => {
    const a = await newUser();
    const asAdmin = await call(a.token, "list_company_members", {});
    expect(asAdmin.isError).toBeFalsy();
    expect(asAdmin.structuredContent.members).toHaveLength(1);

    // Demote A. The token is unchanged, but the role is re-read on every request.
    await env.AUTH_DB.prepare("UPDATE member SET role = 'member' WHERE userId = ? AND organizationId = ?").bind(a.userId, a.orgId).run();
    const asMember = await call(a.token, "list_company_members", {});
    expect(asMember.isError).toBe(true);
    expect(asMember.content[0].text).toMatch(/Forbidden \(403\)/);
  });

  it("cuts off a user removed from their company on the next call", async () => {
    const a = await newUser();
    await env.AUTH_DB.prepare("DELETE FROM member WHERE userId = ? AND organizationId = ?").bind(a.userId, a.orgId).run();
    const res = await mcpRaw(a.token, "tools/call", { name: "list_notes", arguments: {} });
    expect(res.status).toBe(403);
  });
});
