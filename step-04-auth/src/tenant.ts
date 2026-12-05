/** Verified access-token claims (already checked for signature, issuer, audience and expiry). */
type JWTPayload = Record<string, unknown>;

export type Role = "member" | "admin";

/** Who is calling, resolved once per request before any tool runs. */
export interface Caller {
  userId: string;
  orgId: string;
  role: Role;
}

/**
 * Turns verified token claims into a Caller. The user comes from `sub` and the
 * company from `org_id`, both inside the signed token. The role is looked up
 * in D1 on every request, so removing or demoting someone takes effect on
 * their next call even though their token is still valid.
 * Returns null if the user is no longer a member of that company.
 */
export async function resolveCaller(db: D1Database, claims: JWTPayload): Promise<Caller | null> {
  const userId = typeof claims.sub === "string" ? claims.sub : null;
  const orgId = typeof claims.org_id === "string" ? claims.org_id : null;
  if (!userId || !orgId) return null;

  const row = await db
    .prepare("SELECT role FROM member WHERE userId = ? AND organizationId = ?")
    .bind(userId, orgId)
    .first<{ role: string }>();
  if (!row) return null;
  // A member can hold several roles ("admin,member"); admin wins.
  const role: Role = row.role.split(",").map((r) => r.trim()).includes("admin") ? "admin" : "member";
  return { userId, orgId, role };
}
