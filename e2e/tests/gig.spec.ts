import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures.ts";
import { heard, listenIn } from "../listen.ts";

const noise = (page: Page) => page.getByRole("button", { name: "Make some noise" });
const soundSwitch = (page: Page) => page.getByRole("button", { name: "Sound and vibration" });

const isReady = (page: Page) => expect.poll(() => heard(page)).toContain("ready");

/** Changes one event on its way to the page. */
const change = (page: Page, id: string, changes: object) =>
  page.route("**/api/events", async (route) => {
    const reply = await route.fetch();
    const body = (await reply.json()) as { data: { id: string }[] };
    await route.fulfill({ response: reply, json: { ...body, data: body.data.map((event) => (event.id === id ? { ...event, ...changes } : event)) } });
  });

test("an event page has the ticket, the points, the rules and the rest of the day", async ({ page }) => {
  await page.goto("/events/bit-roadies");
  await expect(page.getByRole("heading", { level: 1, name: "BIT Roadies" })).toBeVisible();
  const ticket = page.getByRole("region", { name: "When and where" });
  await expect(ticket).toContainText("9 am to 12 pm");
  await expect(ticket).toContainText("Teams of 2");
  await expect(ticket).toContainText("No pass needed.");
  await expect(page.getByRole("listitem").filter({ hasText: "300" })).toContainText("First");
  await expect(page.getByText("Participation is in teams of two.")).toBeVisible();
  await page.getByRole("link", { name: "Footloose" }).click();
  await expect(page).toHaveURL(/\/events\/footloose$/);
  await expect(page.getByRole("heading", { level: 1, name: "Footloose" })).toBeVisible();
});

test("a night show does not say that no pass is needed", async ({ page }) => {
  await change(page, "bit-roadies", { startsAt: "20:00", endsAt: "23:00" });
  await page.goto("/events/bit-roadies");
  await expect(page.getByRole("region", { name: "When and where" })).toContainText("8 pm to 11 pm");
  await expect(page.getByText("No pass needed.")).toHaveCount(0);
});

test("the lights are off when an event is cancelled, and nobody is asked to make noise", async ({ page }) => {
  await change(page, "bit-roadies", { status: "cancelled", notice: "The judges are ill." });
  await page.goto("/events/bit-roadies");
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(page.getByText("The judges are ill.")).toBeVisible();
  await expect(page.locator(".beam").first()).toBeHidden();
  await expect(noise(page)).toHaveCount(0);
  await expect(page.getByText("No pass needed.")).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
});

test("no name is too long for the smallest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const id of ["speedcubing-battle", "electropoly", "lost-in-translation", "the-bottleneck", "engineers-roast-battle"]) {
    await page.goto(`/events/${id}`);
    const name = page.getByRole("heading", { level: 1 });
    await expect(name).toBeVisible();
    expect(await name.evaluate((heading) => heading.scrollWidth - heading.clientWidth), id).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), id).toBeLessThanOrEqual(320);
  }
});

test("the crowd answers a tap and a key, with sound and a buzz", async ({ page }) => {
  await listenIn(page);
  await page.goto("/events/bit-roadies");
  await isReady(page);
  await noise(page).tap();
  await expect(page.locator(".gig")).toHaveAttribute("data-cheering", "true");
  await expect.poll(() => heard(page)).toContain("buzz 20,40,20,40,60");
  const sounds = async () => (await heard(page)).filter((note) => note === "sound").length;
  expect(await sounds(), "the crowd and six strokes of the dhol").toBe(7);
  await noise(page).focus();
  await page.keyboard.press("Enter");
  await expect.poll(sounds).toBe(14);
});

test("buttons can be heard until someone turns the sound off, and that is remembered", async ({ page }) => {
  await listenIn(page);
  await page.goto("/events");
  await isReady(page);
  await expect(soundSwitch(page)).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Day 2" }).tap();
  await expect.poll(() => heard(page)).toContain("buzz 8");
  expect(await heard(page)).toContain("sound");

  await soundSwitch(page).tap();
  await expect(soundSwitch(page)).toHaveAttribute("aria-pressed", "false");
  const before = await heard(page);
  await page.getByRole("button", { name: "Day 3" }).tap();
  await page.waitForTimeout(200);
  expect(await heard(page)).toEqual(before);

  await page.reload();
  await expect(soundSwitch(page)).toHaveAttribute("aria-pressed", "false");
  await soundSwitch(page).tap();
  await expect(soundSwitch(page)).toHaveAttribute("aria-pressed", "true");
});

test("what was picked for one event does not follow to the next", async ({ page }) => {
  // The real squads belong to another spec, which runs at the same time.
  const me = { id: "u1", email: "captain@example.com", name: "Test Captain", role: "attendee", isBit: false, hasPass: false, xp: 0, shown: "name" };
  const squad = { id: "s1", name: "Test Squad", code: "ABCDEF", leaderId: "u1", points: 0, members: [{ id: "u1", name: "Test Captain" }], entries: [] };
  await page.route("**/api/auth/me", (route) => route.fulfill({ json: { ok: true, data: me } }));
  await page.route("**/api/squad", (route) => route.fulfill({ json: { ok: true, data: squad } }));
  await page.goto("/events/bit-roadies");
  const box = page
    .getByRole("group", { name: /Who is playing/ })
    .getByRole("checkbox")
    .first();
  await box.check();
  await page.getByRole("link", { name: "Bridge the Gap" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Bridge the Gap" })).toBeVisible();
  await expect(box).not.toBeChecked();
});

test.describe("without the sound file", () => {
  // The service worker would hand out its own copy.
  test.use({ serviceWorkers: "block" });

  test("everything still works", async ({ page }) => {
    let refused = 0;
    await page.route(/kit-.*\.mp3/, (route) => {
      refused += 1;
      return route.abort();
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/events/bit-roadies");
    await noise(page).tap();
    await expect(page.locator(".gig")).toHaveAttribute("data-cheering", "true");
    await expect.poll(() => refused).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});
