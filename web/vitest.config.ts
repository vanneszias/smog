import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

process.env.AUTH_SECRET = "only-for-the-tests-not-a-real-secret";

export default defineConfig({
  define: { __LOCAL__: "true" },
  plugins: [
    cloudflareTest(async () => ({
      main: "./src/api/app.ts",
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        d1Databases: ["EMPTY_DB"], // to test a migration
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations("./src/db/migrations"),
        },
      },
    })),
  ],
  test: { setupFiles: ["./src/db/test-setup.ts"] },
});
