// Used only by the Better Auth CLI to generate the D1 migration (`npm run auth:generate`).
// It builds the same auth config as the Worker, against a throwaway in-memory
// SQLite database (D1 is SQLite), so the CLI sees every plugin's tables.
// It never runs in the Worker.
import { DatabaseSync } from "node:sqlite";
import { createAuth } from "../src/auth";

export const auth = createAuth(
  {
    BETTER_AUTH_URL: "http://localhost:8787",
    BETTER_AUTH_SECRET: "schema-generation-only-not-a-secret-000000",
  } as Env,
  new DatabaseSync(":memory:"),
);
