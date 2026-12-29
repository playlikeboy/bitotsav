import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, type Person, signIn, test } from "../fixtures.ts";

const PUBLIC = [
  "/",
  "/events",
  "/events/battle-of-bands",
  "/map",
  "/map?place=shorbagh-1",
  "/play",
  "/play/where",
  "/play/dhol",
  "/alerts",
  "/wall",
  "/leaderboard",
  "/leaderboard?board=all",
  "/leaderboard?board=stamps",
  "/brand",
  "/privacy",
  "/login",
  "/stage",
];
const SIGNED_IN: readonly (readonly [string, Person])[] = [
  ["/pass", "outsider"],
  ["/pass", "offline"],
  ["/squad", "outsider"],
  ["/me", "outsider"],
  ["/play/stamps", "outsider"],
  ["/leaderboard?board=dhol", "outsider"],
  ["/crew", "crew"],
  ["/admin", "admin"],
];

/** Collects everything the browser complains about, including blocked content. */
function listen(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
  return problems;
}

/** The bot check logs messages of its own when it runs without a network, and they are not ours to fix. */
const isFromTurnstile = (problem: string) => (problem.match(/https?:\/\/[^\s'")]+/g) ?? []).some((url) => new URL(url).hostname === "challenges.cloudflare.com");

async function check(page: Page, path: string): Promise<void> {
  const problems = listen(page);
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
  await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => undefined);
  expect(await page.title()).toContain("Bitotsav");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "sideways scroll").toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).exclude("iframe").analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.html).join(" | ")}`)).toEqual([]);
  expect(problems.filter((problem) => !isFromTurnstile(problem))).toEqual([]);
}

test.use({ reducedMotion: "reduce" } as object);

for (const path of PUBLIC) {
  test(`${path} is accessible and free of errors`, ({ page }) => check(page, path));
}

for (const [path, person] of SIGNED_IN) {
  test(`${path} is accessible and free of errors, signed in as ${person}`, async ({ page, context }) => {
    await signIn(context, person);
    await check(page, path);
  });
}

test("every admin section is accessible", async ({ page, context }) => {
  await signIn(context, "admin");
  await page.goto("/admin");
  for (const name of ["People", "Night pass list", "Events", "Announcements", "Print", "Settings", "Log"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Loading")).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(violations.map(({ id, nodes }) => `${name} ${id}: ${nodes[0]?.html}`)).toEqual([]);
  }
});

test("the opening animation plays, and the page works while it does", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "no-preference" });
  const page = await context.newPage();
  const problems = listen(page);
  await page.goto("/");
  await page.getByRole("link", { name: "See the events" }).click();
  await expect(page).toHaveURL(/\/events$/);
  expect(problems).toEqual([]);
  await context.close();
});

test("an unknown page says so with a 404", async ({ page }) => {
  const reply = await page.goto("/no-such-page");
  expect(reply?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("events can be filtered, searched and saved to a plan", async ({ page }) => {
  await page.goto("/events");
  await page.getByRole("button", { name: "Day 2" }).click();
  await expect(page.getByRole("heading", { name: "Day 1" })).toHaveCount(0);
  await page.getByRole("button", { name: "All days" }).click();
  await page.getByPlaceholder("Search by name, venue or club").fill("dhwani");
  await expect(page.getByRole("heading", { name: "Battle of Bands" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Clay-zy" })).toHaveCount(0);
  await page.getByRole("button", { name: "Save Battle of Bands to your plan" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Your plan (1)" }).click();
  await expect(page.getByRole("heading", { name: "Battle of Bands" })).toBeVisible();
});

test("the map finds a place and works from the keyboard", async ({ page }) => {
  await page.goto("/map");
  await page.getByPlaceholder("Search for a place").fill("xerox");
  await page.getByRole("button", { name: "MS Xerox" }).click();
  await expect(page.getByRole("heading", { name: "MS Xerox" })).toBeVisible();
  const map = page.getByRole("application");
  const before = await map.getAttribute("viewBox");
  await map.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("+");
  expect(await map.getAttribute("viewBox")).not.toBe(before);
});
