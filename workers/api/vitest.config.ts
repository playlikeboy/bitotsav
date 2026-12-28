import { mkdirSync } from "node:fs";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Wrangler refuses to load the config when the web build is missing. Page tests use a fake shell.
mkdirSync(new URL("../../apps/web/dist", import.meta.url), { recursive: true });

export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      main: "./src/index.ts",
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations("./migrations"),
          APP_SECRET: "only-for-tests",
          PASS_SIGNING_KEY: "11".repeat(32),
          VAPID_PRIVATE_KEY: "22".repeat(32),
          TURNSTILE_SECRET: "only-for-tests",
          ADMIN_EMAILS: "Boss@example.com, second@example.com",
        },
      },
    }),
  ],
  test: {
    setupFiles: ["./test/setup.ts"],
    coverage: { provider: "istanbul" as const, include: ["src/**/*.ts"], thresholds: { statements: 80, branches: 75, functions: 80, lines: 80 } },
  },
}));
