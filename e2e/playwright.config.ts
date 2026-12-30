import { defineConfig, devices } from "@playwright/test";
import { PORT } from "./people.ts";

const url = `http://localhost:${PORT}`;
const executablePath = process.env.CHROMIUM_PATH;

export default defineConfig({
  testDir: "tests",
  outputDir: `test-results/${PORT}`,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 4,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: url,
    // The opening covers the home page on a first visit. Every test but its own starts as a second visit.
    storageState: { cookies: [], origins: [{ origin: url, localStorage: [{ name: "film-seen", value: "1" }] }] },
    trace: "retain-on-failure",
    // Like on a phone: a page is silent until someone taps it.
    launchOptions: { ...(executablePath && { executablePath }), args: ["--no-sandbox", "--disable-gpu", "--autoplay-policy=document-user-activation-required"] },
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, testMatch: ["pages.spec.ts", "landing.spec.ts"] },
  ],
  webServer: { command: "node server.mjs", url: `${url}/api/health`, timeout: 90_000, stdout: "ignore", gracefulShutdown: { signal: "SIGTERM", timeout: 5000 } },
});
