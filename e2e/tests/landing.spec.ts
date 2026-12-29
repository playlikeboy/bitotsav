import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures.ts";

const sunSection = (page: Page) => page.locator(".sun");
const sun = (page: Page) => page.getByRole("slider", { name: "Time of day" });

test("the sun shows what is on at each hour", async ({ page }) => {
  await page.goto("/");
  await expect(sun(page)).toHaveAttribute("aria-valuetext", /^10:30 am, \d+ events on$/);
  await expect(sunSection(page).getByRole("link", { name: /^Footloose/ })).toBeVisible();
  await sun(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(sun(page)).toHaveAttribute("aria-valuetext", /^10:45 am/);
  await page.keyboard.press("Home");
  await expect(sunSection(page).getByText("8 am", { exact: true })).toBeVisible();
  await expect(sunSection(page).getByText("Nothing is on right now")).toBeVisible();
  await sun(page).fill(String(21 * 60));
  await expect(sunSection(page).getByRole("link", { name: "night pass" })).toBeVisible();
});

test("the sun can be dragged, and another day has other events", async ({ page, isMobile }) => {
  test.skip(isMobile, "a drag with a mouse");
  await page.goto("/");
  await sun(page).scrollIntoViewIfNeeded();
  const box = await sun(page).boundingBox();
  if (!box) throw new Error("The sky is not on the page");
  const y = box.y + box.height / 2;
  // The handle is as wide as the sun, so it is taken at its middle.
  await page.mouse.move(box.x + box.width * 0.17, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, y, { steps: 5 });
  await page.mouse.up();
  await expect(sun(page)).toHaveAttribute("aria-valuetext", /^(8|9)(:\d\d)? pm/);
  await sun(page).fill(String(10 * 60 + 30));
  const first = await sunSection(page).locator(".sun-events").innerText();
  await sunSection(page).getByText("Day 2", { exact: true }).click();
  await expect(sunSection(page).locator(".sun-now")).not.toContainText(first.split("\n")[0] ?? "");
});

/** One finger that goes down, moves in steps and lifts. Playwright itself can only tap. */
async function swipe(page: Page, from: { x: number; y: number }, by: { x: number; y: number }) {
  const finger = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", share: number) =>
    finger.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: from.x + by.x * share, y: from.y + by.y * share }] });
  await touch("touchStart", 0);
  for (const share of [0.1, 0.25, 0.5, 0.75, 1]) await touch("touchMove", share);
  await touch("touchEnd", 1);
  await finger.detach();
}

const middleOf = async (page: Page, selector: string) => {
  const part = page.locator(selector);
  await part.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const box = await part.boundingBox();
  if (!box) throw new Error(`${selector} is not on the page`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test("a finger can move the sun and hit the dhol, or scroll past both", async ({ page, isMobile }) => {
  test.skip(!isMobile, "needs a finger");
  await page.goto("/");
  await expect(sun(page)).toHaveAttribute("aria-valuetext", /^10:30 am, \d+ events on$/);
  const sky = await middleOf(page, ".sun-sky");
  const before = await page.evaluate(() => scrollY);
  await swipe(page, sky, { x: 4, y: -120 });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 50);
  await expect(sun(page)).toHaveAttribute("aria-valuetext", /^10:30 am/);
  await swipe(page, await middleOf(page, ".sun-sky"), { x: 90, y: 4 });
  await expect(sun(page)).toHaveAttribute("aria-valuetext", /^\d+(:\d\d)? pm/);

  const dhol = await middleOf(page, ".dhol-hit");
  await swipe(page, { x: dhol.x - 60, y: dhol.y }, { x: 4, y: -120 });
  await expect(page.locator(".dhol-stage")).toContainText("In a dhol battle");
  const drum = await middleOf(page, ".dhol-hit");
  await page.touchscreen.tap(drum.x - 60, drum.y);
  await expect(page.locator(".dhol-stage")).toContainText("1 beat");
});

test("past artists are on the wall, and the light follows the scroll", async ({ page }) => {
  await page.goto("/");
  const rows = page
    .getByRole("heading", { name: "They have stood on this stage" })
    .locator("xpath=ancestor::*[contains(@class,'artists')][last()]")
    .getByRole("listitem");
  await expect(rows).toHaveCount(10);
  await expect(rows.first()).toContainText("2026");
  const last = rows.last();
  await last.evaluate((row) => scrollTo(0, row.getBoundingClientRect().top + scrollY + row.clientHeight / 2 - innerHeight / 2));
  await expect(last).toHaveAttribute("data-lit", "true");
  await expect(page.locator(".artists-wall li[data-lit]")).toHaveCount(1);
});

test("the dhol answers a tap and a key", async ({ page }) => {
  await page.goto("/");
  const stage = page.locator(".dhol-stage");
  await stage.getByRole("button", { name: "Deep side" }).click();
  await expect(stage).toContainText("1 beat");
  await stage.getByRole("button", { name: "Sharp side" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await expect(stage).toContainText("3 beats");
  await stage.getByRole("link", { name: "Join a dhol battle" }).click();
  await expect(page).toHaveURL(/\/play\/dhol$/);
});

test("a name gets an animal, and the name is not sent anywhere", async ({ page }) => {
  await page.goto("/");
  const yours = page.locator(".yours");
  const sent: string[] = [];
  page.on("request", (request) => sent.push(`${request.url()} ${request.postData() ?? ""}`));
  await yours.getByLabel("Name").fill("  Asha   Tirkey ");
  await expect(yours.getByRole("status")).toHaveText(/^Asha Tirkey walks as an? \w+\.$/);
  const said = await yours.getByRole("status").innerText();
  await yours.getByLabel("Name").fill("asha tirkey");
  await expect(yours.getByRole("status")).toHaveText(said, { ignoreCase: true });
  expect(sent.filter((request) => /asha|tirkey/i.test(request))).toEqual([]);
});

test("the last section leads to the alerts", async ({ page }) => {
  await page.goto("/");
  await page.locator(".last").getByRole("link", { name: "Turn on alerts" }).click();
  await expect(page).toHaveURL(/\/alerts$/);
});

test("nothing on the page is wider than a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await expect(page.locator(".last")).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const cut = await page
    .locator(".artist-name")
    .evaluateAll((names) => names.filter((name) => name.getBoundingClientRect().right > innerWidth).map((name) => name.textContent));
  expect(cut).toEqual([]);
});
