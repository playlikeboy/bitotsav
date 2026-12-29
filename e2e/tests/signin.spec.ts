import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "../fixtures.ts";

const MAIL = fileURLToPath(new URL("../../workers/api/.wrangler/tmp/email/", import.meta.url));

/** Local wrangler writes each email to a file instead of sending it. */
function lastCode(since: number): string | undefined {
  const files = readdirSync(MAIL, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".txt"))
    .map((name) => ({ path: join(MAIL, name), at: statSync(join(MAIL, name)).mtimeMs }))
    .filter(({ at }) => at >= since)
    .sort((a, b) => b.at - a.at);
  return files[0] && readFileSync(files[0].path, "utf8").match(/code is (\d{6})/)?.[1];
}

test("a visitor signs in by email, adds their details and learns that day events need no pass", async ({ page }) => {
  const since = Date.now() - 1000;
  await page.goto("/pass");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  await page.getByLabel("Email").fill(`visitor-${since}@example.com`);
  await page.getByRole("button", { name: "Email me a code" }).click({ timeout: 30_000 });
  await expect(page.getByLabel("Six-digit code")).toBeVisible();

  await page.getByLabel("Six-digit code").fill("000000");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();

  await expect.poll(() => lastCode(since)).toMatch(/^\d{6}$/);
  await page.getByLabel("Six-digit code").fill(lastCode(since) ?? "");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("heading", { name: "One more step" })).toBeVisible();
  await page.getByLabel("Full name").fill("Visiting Student");
  await page.getByLabel("Phone").fill("9123456780");
  await page.getByLabel("College").fill("Ranchi University");
  await page.getByRole("button", { name: "Save and continue" }).click();

  await expect(page).toHaveURL(/\/pass$/);
  await expect(page.getByRole("heading", { name: "You do not need a pass for the day" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Make my night pass" })).toHaveCount(0);
});

test("a link cannot send people to another site after sign-in", async ({ as }) => {
  const page = await as("outsider");
  for (const next of ["//evil.example", "/\\evil.example", "https://evil.example"]) {
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await expect(page).toHaveURL(/localhost:\d+\/$/);
  }
});

test("someone can delete their account, and it is gone", async ({ as }) => {
  const page = await as("leaver");
  await page.goto("/me");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await page.goto("/me");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});
