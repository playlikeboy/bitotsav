import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures.ts";
import { heard, listenIn } from "../listen.ts";

const film = (page: Page) => page.locator(".film");
const skip = (page: Page) => page.getByRole("button", { name: "Skip the opening" });
const wasSeen = (page: Page) => page.evaluate(() => localStorage.getItem("film-seen"));

/** What is on a canvas, as text, so that two moments can be compared. */
const pictureOf = (page: Page, canvas: string) => page.locator(canvas).evaluate((element) => (element as HTMLCanvasElement).toDataURL());

/** Scrolls to a point in the palash scene, from 0 at its start to 1 at its end. */
const windTo = (page: Page, share: number) =>
  page.locator(".palash").evaluate((section, to) => {
    scrollTo(0, section.getBoundingClientRect().top + scrollY + to * ((section as HTMLElement).offsetHeight - innerHeight));
  }, share);

test.describe("on a first visit", () => {
  test.use({ storageState: { cookies: [], origins: [] }, reducedMotion: "no-preference" } as object);

  test("the opening plays once, over a page that is already there", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await expect(film(page)).toBeVisible();
    await expect(page.getByRole("link", { name: "See the events" })).toBeAttached();
    await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
    await expect(film(page)).toHaveAttribute("data-cue", "name", { timeout: 20_000 });
    await expect(film(page)).toHaveCount(0, { timeout: 20_000 });
    await page.reload();
    await expect(page.getByRole("link", { name: "See the events" })).toBeVisible();
    await expect(film(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  const ask = (page: Page) => page.getByRole("button", { name: "Start with sound" });
  const picture = (page: Page) => page.locator(".film-picture");

  test("it waits a moment for a tap, and starts in silence without one", async ({ page }) => {
    await listenIn(page);
    await page.goto("/");
    await expect(ask(page)).toBeVisible();
    await expect(picture(page)).toBeVisible({ timeout: 8000 });
    await expect(ask(page)).toHaveCount(0);
    await expect(film(page)).toHaveAttribute("data-cue", "line", { timeout: 10_000 });
    expect((await heard(page)).filter((note) => note !== "ready")).toEqual([]);
  });

  const STARTS: readonly (readonly [string, (page: Page) => Promise<unknown>])[] = [
    ["the button", (page) => ask(page).tap()],
    ["a tap on the title", (page) => page.touchscreen.tap(120, 200)],
    [
      "the keyboard",
      async (page) => {
        await ask(page).focus();
        await page.keyboard.press("Enter");
      },
    ],
  ];
  for (const [name, start] of STARTS) {
    test(`${name} starts it with music, and Skip ends both`, async ({ page }) => {
      await listenIn(page);
      await page.goto("/");
      await expect(ask(page)).toBeVisible();
      await start(page);
      await expect(picture(page)).toBeVisible({ timeout: 3000 });
      await expect.poll(async () => (await heard(page)).filter((sound) => sound.startsWith("music")).length).toBeGreaterThan(0);
      await skip(page).click();
      await expect(film(page)).toHaveCount(0, { timeout: 2000 });
      expect(await heard(page)).toContain("stop");
    });
  }

  test("someone who turned the sound off is not asked", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("sound", "off"));
    await page.goto("/");
    await expect(picture(page)).toBeVisible({ timeout: 3000 });
    await expect(ask(page)).toHaveCount(0);
  });

  const WAYS_OUT: readonly (readonly [string, (page: Page) => Promise<unknown>])[] = [
    ["the Skip button", (page) => skip(page).click()],
    [
      "a tap",
      async (page) => {
        await expect(picture(page)).toBeVisible({ timeout: 8000 });
        await page.touchscreen.tap(120, 300);
      },
    ],
    ["the Escape key", (page) => page.keyboard.press("Escape")],
    ["scrolling", (page) => page.mouse.wheel(0, 300)],
  ];
  for (const [name, leave] of WAYS_OUT) {
    test(`${name} ends the opening at once`, async ({ page }) => {
      await page.goto("/");
      await expect(skip(page)).toBeVisible();
      await leave(page);
      await expect(film(page)).toHaveCount(0, { timeout: 2000 });
      await expect(page).toHaveURL(/\/$/);
      expect(await wasSeen(page)).toBe("1");
      await page.getByRole("link", { name: "See the events" }).click();
      await expect(page).toHaveURL(/\/events$/);
    });
  }

  test("it can be watched again", async ({ page }) => {
    await page.goto("/");
    await skip(page).click();
    await expect(film(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Watch the opening" }).click();
    await expect(film(page)).toBeVisible();
    await expect(page.locator(".film-picture")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(film(page)).toHaveCount(0);
  });

  test("without its file the page is simply there, and it tries again next time", async ({ page }) => {
    await page.route("**/assets/Film-*.js", (route) => route.abort());
    await page.goto("/");
    await expect(film(page)).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByRole("link", { name: "See the events" })).toBeVisible();
    expect(await wasSeen(page)).toBeNull();
  });

  test("a file that comes too late does not start it any more", async ({ page }) => {
    let arrive: () => void = () => undefined;
    const file = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    await page.route("**/assets/Film-*.js", async (route) => {
      await file;
      await route.continue();
    });
    await page.goto("/");
    await expect(film(page)).toBeVisible();
    await expect(film(page)).toHaveCount(0, { timeout: 15_000 });
    const loaded = page.waitForResponse("**/assets/Film-*.js");
    arrive();
    await loaded;
    await page.waitForTimeout(300);
    await expect(film(page)).toHaveCount(0);
    expect(await wasSeen(page)).toBeNull();
  });

  test("asking for less motion in the middle of it goes straight to the page", async ({ page }) => {
    await page.goto("/");
    await expect(film(page)).toBeVisible();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(film(page)).toHaveCount(0, { timeout: 2000 });
    await page.getByRole("link", { name: "See the events" }).click();
    await expect(page).toHaveURL(/\/events$/);
  });

  test("the opening is accessible", async ({ page }) => {
    await page.goto("/");
    await expect(skip(page)).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).include(".film").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
  });

  test("other pages never load it", async ({ page }) => {
    const files: string[] = [];
    page.on("request", (request) => files.push(request.url()));
    await page.goto("/events");
    await expect(page.getByRole("heading", { name: "Battle of Bands" })).toBeVisible();
    expect(files.filter((url) => /Film|PalashScene|NightScene/.test(url))).toEqual([]);
    await expect(film(page)).toHaveCount(0);
  });
});

test.describe("for someone who asked for less motion", () => {
  test.use({ storageState: { cookies: [], origins: [] }, reducedMotion: "reduce" } as object);

  test("there is no opening, and the story is told in four pictures", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "See the events" })).toBeVisible();
    await expect(film(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Watch the opening" })).toHaveCount(0);
    await expect(page.locator(".palash")).toHaveCount(0);
    const stills = page.locator(".palash-stills li");
    await expect(stills).toHaveCount(4);
    await stills.last().scrollIntoViewIfNeeded();
    await expect(stills.last().locator("canvas")).toBeVisible();
    await expect(stills.last()).toContainText("as if the forest is burning");
  });
});

test.describe("on a later visit", () => {
  test.use({ reducedMotion: "no-preference" } as object);

  test("one button stops the animals and everything in the air", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Stop the animals" }).click();
    await expect(page.getByRole("button", { name: "Let the animals walk" })).toBeVisible();
    const before = [await pictureOf(page, ".wall-herd"), await pictureOf(page, ".wall-drift")];
    await page.waitForTimeout(400);
    expect([await pictureOf(page, ".wall-herd"), await pictureOf(page, ".wall-drift")]).toEqual(before);
    await page.getByRole("button", { name: "Let the animals walk" }).click();
    await expect.poll(() => pictureOf(page, ".wall-herd")).not.toBe(before[0]);
  });

  test("scrolling winds the palash forwards and back", async ({ page }) => {
    await page.goto("/");
    const chapter = page.locator(".palash li[data-now]");
    await windTo(page, 0);
    await expect(chapter).toHaveText("All winter, the palash is an ordinary tree.");
    await windTo(page, 0.3);
    await expect(chapter).toHaveText("In spring it drops every leaf.");
    await windTo(page, 1);
    await expect(chapter).toContainText("as if the forest is burning");
    await page.waitForTimeout(800);
    const end = await pictureOf(page, ".palash canvas");
    await page.waitForTimeout(400);
    expect(await pictureOf(page, ".palash canvas"), "nothing moves by itself").toBe(end);
    await windTo(page, 0);
    await expect(chapter).toHaveText("All winter, the palash is an ordinary tree.");
  });
});

test.describe("when the drawings cannot be loaded", () => {
  // The service worker would hand out its own copy of them.
  test.use({ reducedMotion: "no-preference", serviceWorkers: "block" } as object);

  test("the story is told in words, and the rest of the page is there", async ({ page }) => {
    await page.route(/assets\/(PalashScene|NightScene)-.*\.js/, (route) => route.abort());
    await page.goto("/");
    await page.locator(".days").scrollIntoViewIfNeeded();
    await expect(page.locator(".palash-stills li")).toHaveCount(4);
    await expect(page.locator(".palash-stills")).toContainText("as if the forest is burning");
    await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
    await expect(page.getByRole("contentinfo").getByRole("link", { name: "Shaswat" })).toBeVisible();
    await expect(page.getByRole("link", { name: "See the events" })).toBeAttached();
  });
});

test("the footer says who made the site", async ({ page }) => {
  await page.goto("/privacy");
  const link = page.getByRole("contentinfo").getByRole("link", { name: "Shaswat" });
  await expect(link).toHaveAttribute("href", "https://www.linkedin.com/in/sh20raj/");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.getByRole("contentinfo").getByRole("img", { name: "with love" })).toBeVisible();
});

test("an animal walks while a page waits for the server", async ({ page }) => {
  await page.route("**/api/events", () => undefined);
  await page.goto("/events");
  const waiting = page.getByRole("status").filter({ hasText: "Loading events" });
  await expect(waiting).toBeVisible();
  await expect(waiting.locator(".walker, .creature")).toBeVisible();
});

test("a flower grows until the script has arrived, then makes way for the page", async ({ page }) => {
  let arrive: () => void = () => undefined;
  const script = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  await page.route("**/assets/index-*.js", async (route) => {
    await script;
    await route.continue();
  });
  await page.goto("/privacy", { waitUntil: "commit" });
  await expect(page.locator(".boot .bloom")).toBeVisible();
  arrive();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".boot")).toHaveCount(0);
});
