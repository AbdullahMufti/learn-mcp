import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  // Read the D1 migrations in Node, pass them to the Workers runtime as a binding,
  // and apply them in test/setup.ts before the tests run.
  const migrations = await readD1Migrations(path.join(__dirname, "migrations"));
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          bindings: { TEST_MIGRATIONS: migrations, BETTER_AUTH_URL: "http://localhost", BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-00" },
        },
      }),
    ],
    test: { setupFiles: ["./test/setup.ts"] },
  };
});
