import { cimd } from "@better-auth/cimd";
import { mcp } from "@better-auth/mcp";
import { betterAuth } from "better-auth";
import { jwt, organization } from "better-auth/plugins";
import { fetchClientMetadataResource } from "./cimd-fetch";

/**
 * Better Auth for this Worker: email + password sign-in, companies and roles
 * (organization plugin), and an OAuth 2.1 server for MCP clients (mcp + cimd + jwt).
 * Auth data lives in D1 (binding AUTH_DB). Nothing here holds request data.
 */
export function createAuth(env: Env, database: unknown = env.AUTH_DB) {
  const baseURL = env.BETTER_AUTH_URL; // e.g. https://learn-mcp-step-04.<you>.workers.dev
  const mcpResource = `${baseURL}/mcp`;

  const auth = betterAuth({
    baseURL,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    // The Worker passes its D1 binding; the schema script passes a local SQLite file.
    database: database as Parameters<typeof betterAuth>[0]["database"],
    emailAndPassword: { enabled: true, minPasswordLength: 10 },
    // Connectors' sign-in pages are served from this same origin.
    trustedOrigins: [baseURL],
    databaseHooks: {
      session: {
        create: {
          // Every new session starts in a company the user belongs to (their first one).
          before: async (session) => {
            const orgId = await firstCompanyOf(env.AUTH_DB, session.userId);
            return { data: { ...session, activeOrganizationId: orgId } };
          },
        },
      },
    },
    plugins: [
      // Companies (tenants) with roles. The creator of a company is its admin.
      organization({ creatorRole: "admin" }),
      // Signs access tokens as JWTs, so /mcp can verify them with the JWKS.
      jwt(),
      mcp({
        resource: mcpResource,
        loginPage: "/login",
        consentPage: "/consent",
        // CIMD (below) is how current Claude and ChatGPT identify themselves.
        // Dynamic Client Registration stays on only as the fallback the spec
        // still allows, for clients that don't support CIMD yet.
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        // The company the token is for is fixed when the user consents: their
        // active company at that moment. It is stored as the consent's reference
        // and copied into the token, so no tool ever takes a company id.
        postLogin: {
          page: "/login",
          shouldRedirect: () => false,
          consentReferenceId: async ({ user, session }): Promise<string> => {
            const active = session.activeOrganizationId;
            if (typeof active === "string" && active) return active;
            // First sign-in: the user has no company yet, so create a personal
            // one where they are admin (the organization plugin's creatorRole).
            const existing = await firstCompanyOf(env.AUTH_DB, user.id);
            if (existing) return existing;
            const org: { id: string } | null = await auth.api.createOrganization({
              body: {
                name: `${user.name || user.email.split("@")[0]}'s company`,
                slug: `personal-${user.id.toLowerCase()}`,
                userId: user.id,
              },
            });
            if (!org) throw new Error("Could not create a personal company");
            return org.id;
          },
        },
        customAccessTokenClaims: ({ referenceId }) => (referenceId ? { org_id: referenceId } : {}),
      }),
      // Claude and ChatGPT identify themselves with a Client ID Metadata Document URL.
      cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
    ],
  });
  return auth;
}

/** The company a user joined first, or null if they belong to none. */
async function firstCompanyOf(db: D1Database, userId: string): Promise<string | null> {
  const row = await db
    .prepare("SELECT organizationId FROM member WHERE userId = ? ORDER BY createdAt LIMIT 1")
    .bind(userId)
    .first<{ organizationId: string }>();
  return row?.organizationId ?? null;
}

export type Auth = ReturnType<typeof createAuth>;
