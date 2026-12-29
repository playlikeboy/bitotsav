import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, type Person, signIn, test } from "../fixtures.ts";

const AFTER_DARK: readonly (readonly [string, Person | null])[] = [
  ["/", null],
  ["/events", null],
  ["/events/battle-of-bands", "leader"],
  ["/map?place=shorbagh-1", null],
  ["/play", null],
  ["/play/where", null],
  ["/play/dhol", null],
  ["/alerts", null],
  ["/wall", null],
  ["/leaderboard", null],
  ["/leaderboard?board=dhol", "outsider"],
  ["/brand", null],
  ["/privacy", null],
  ["/login", null],
  ["/pass", "outsider"],
  ["/squad", "outsider"],
  ["/me", "outsider"],
  ["/play/stamps", "outsider"],
  ["/crew", "crew"],
  ["/admin", "admin"],
];

const themeOf = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);

test.describe("on a phone in dark mode", () => {
  test.use({ colorScheme: "dark", reducedMotion: "reduce" } as object);

  for (const [path, person] of AFTER_DARK) {
    test(`${path} can be read at night`, async ({ page, context }) => {
      if (person) await signIn(context, person);
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
      await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => undefined);
      expect(await themeOf(page)).toBe("night");
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2aa", "wcag21aa", "wcag22aa"]).exclude("iframe").analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.html).join(" | ")}`)).toEqual([]);
    });
  }

  test("choosing day beats the phone, and is remembered", async ({ page }) => {
    await page.goto("/events");
    await page.getByRole("button", { name: "Day", exact: true }).click();
    expect(await themeOf(page)).toBe("day");
    await page.reload();
    await expect(page.getByRole("button", { name: "Day", exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(await themeOf(page)).toBe("day");
    await page.getByRole("button", { name: "Same as phone" }).click();
    expect(await themeOf(page)).toBe("night");
  });
});

test("the page follows the phone when it switches", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  expect(await themeOf(page)).toBe("day");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => themeOf(page)).toBe("night");
});

test("every brand download is there", async ({ page, request }) => {
  await page.goto("/brand");
  await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
  const files = await page.locator('main a[href^="/brand/"]').evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
  expect(files.length).toBeGreaterThan(5);
  for (const file of files) {
    const reply = await request.get(file);
    expect([file, reply.status()]).toEqual([file, 200]);
    expect(reply.headers()["content-type"], file).toMatch(/^(image\/png|application\/(pdf|zip|x-zip-compressed))/);
  }
});
