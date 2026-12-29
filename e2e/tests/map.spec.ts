import AxeBuilder from "@axe-core/playwright";
import { findPlace, findRoute, lengths, type Spot, spotAt, toGps } from "@bitotsav/shared";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "../fixtures.ts";

const at = (id: string): Spot => findPlace(id)?.at as Spot;
const FROM = at("hostel-1");
const TO = at("hot-n-cold");
const ROUTE = findRoute(FROM, TO);
const ALONGS = lengths(ROUTE.line);
const FAR_AWAY: Spot = [9000, 14_000];

const place = (context: BrowserContext, spot: Spot, accuracy = 6): Promise<void> => {
  const { lat, lon } = toGps(spot);
  return context.setGeolocation({ latitude: lat, longitude: lon, accuracy });
};
const walkTo = (context: BrowserContext, metres: number): Promise<void> => place(context, spotAt(ROUTE.line, ALONGS, metres));

const walkScreen = (page: Page) => page.getByRole("dialog", { name: "Walking to Hot 'N' Cold" });
const spoken = (page: Page) => walkScreen(page).locator(".sr-only");

async function startWalking(page: Page, context: BrowserContext): Promise<void> {
  await context.grantPermissions(["geolocation"]);
  await place(context, FROM);
  await page.goto("/map?place=hot-n-cold&from=me");
  await page.getByRole("button", { name: "Start walking" }).click();
  await expect(walkScreen(page)).toBeVisible();
}

const audit = async (page: Page): Promise<string[]> => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  return violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.html).join(" | ")}`);
};

test.use({ reducedMotion: "reduce" } as object);

test.describe("walking with the phone's position", () => {
  test("the banner moves on with every turn until the walk is over", async ({ page, context }) => {
    await startWalking(page, context);
    const banner = walkScreen(page).locator(".walk-next");
    await expect(banner).toContainText("Walk out to the road");
    await expect(banner).toContainText("Then in 40 m turn right onto the road");

    await walkTo(context, 100);
    await expect(banner).toContainText("Turn right by Apni Rasoi");
    await expect(banner).toContainText("190 m");
    await expect(spoken(page)).toHaveText("In 190 metres, turn right by Apni Rasoi.");
    // The distance counts down on screen, but nothing new is read out until the turn is close.
    await walkTo(context, 200);
    await expect(banner).toContainText("90 m");
    await expect(spoken(page)).toHaveText("In 190 metres, turn right by Apni Rasoi.");
    await walkTo(context, 280);
    await expect(spoken(page)).toHaveText("Now turn right by Apni Rasoi.");

    await walkTo(context, ROUTE.metres - 3);
    await expect(walkScreen(page).getByRole("heading", { name: "Hot 'N' Cold" })).toBeVisible();
    await expect(spoken(page)).toHaveText("You have arrived at Hot 'N' Cold.");
    await walkScreen(page).getByRole("button", { name: "Done" }).click();
    await expect(walkScreen(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/map\?place=hot-n-cold$/);
  });

  test("leaving the route brings a new one, and one bad reading does not", async ({ page, context }) => {
    await startWalking(page, context);
    await walkTo(context, 150);
    await expect(spoken(page)).toHaveText(/^In 140 metres/);
    const [x, y] = spotAt(ROUTE.line, ALONGS, 150).map(Math.round) as [number, number];
    // Readings sent in a hurry are merged, so each one has to show on the map before the next.
    const stray = async (east: number) => {
      await place(context, [x + east, y]);
      await expect(walkScreen(page).locator(".map-you")).toHaveAttribute("style", new RegExp(`\\(${x + east}px`));
    };
    await stray(70);
    await walkTo(context, 160);
    await expect(walkScreen(page).locator(".walk-next")).toContainText("130 m");
    await expect(walkScreen(page).getByText("here is a new route")).toHaveCount(0);

    await stray(70);
    await place(context, [x + 74, y + 2]);
    await expect(walkScreen(page).getByText("You went another way, so here is a new route.")).toBeVisible();
    await expect(spoken(page)).toHaveText(/^New route\. /);
  });

  test("the map can be moved, turned north and brought back", async ({ page, context }) => {
    await startWalking(page, context);
    const map = walkScreen(page).getByRole("application");
    const ground = map.locator("> g");
    await expect(ground).toHaveAttribute("transform", /^rotate/);
    await walkScreen(page).getByRole("button", { name: "Keep north at the top" }).click();
    await expect(ground).not.toHaveAttribute("transform", /./);

    const before = await map.getAttribute("viewBox");
    await map.focus();
    await page.keyboard.press("ArrowRight");
    await expect(map).not.toHaveAttribute("viewBox", before ?? "");
    await walkScreen(page).getByRole("button", { name: "Back to me" }).click();
    await expect(map).toHaveAttribute("viewBox", before ?? "");
  });

  test("steps, voice and end all work from the keyboard", async ({ page, context }) => {
    await startWalking(page, context);
    const voice = walkScreen(page).getByRole("button", { name: "Spoken directions" });
    await expect(voice).toHaveAttribute("aria-pressed", "false");
    await voice.press("Enter");
    await expect(voice).toHaveAttribute("aria-pressed", "true");
    await walkScreen(page).getByRole("button", { name: "Steps" }).press("Enter");
    await expect(walkScreen(page).getByRole("listitem")).toHaveCount(ROUTE.steps.length);
    await page.keyboard.press("Escape");
    await expect(walkScreen(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Start walking" })).toBeFocused();

    await page.getByRole("button", { name: "Start walking" }).click();
    await expect(voice).toHaveAttribute("aria-pressed", "true");
  });

  test("going back in the browser ends the walk for good", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await place(context, FROM);
    await page.goto("/map?place=hot-n-cold");
    await page.getByRole("button", { name: "Directions" }).click();
    await page.getByRole("button", { name: "Start walking" }).click();
    await expect(walkScreen(page)).toBeVisible();
    await page.goBack();
    await expect(walkScreen(page)).toHaveCount(0);
    await page.goForward();
    await expect(page.getByRole("button", { name: "Start walking" })).toBeVisible();
    await expect(walkScreen(page)).toHaveCount(0);
  });

  test("only a voice that is on the phone reads directions aloud", async ({ page, context }) => {
    await page.addInitScript(() => {
      const online = { name: "Online", lang: "en-IN", localService: false };
      const own = { name: "Own", lang: "en-GB", localService: true };
      const synthesis = Object.assign(new EventTarget(), { voices: [online], said: [] as string[] });
      const speech = Object.assign(synthesis, {
        getVoices: () => synthesis.voices,
        speak: (words: { voice: { name: string }; text: string }) => synthesis.said.push(`${words.voice.name}: ${words.text}`),
        cancel: () => undefined,
        find: () => {
          synthesis.voices = [online, own];
          synthesis.dispatchEvent(new Event("voiceschanged"));
        },
      });
      Object.defineProperty(window, "speechSynthesis", { value: speech });
      class Words {
        constructor(readonly text: string) {}
      }
      Object.defineProperty(window, "SpeechSynthesisUtterance", { value: Words });
    });
    const said = () => page.evaluate(() => (speechSynthesis as unknown as { said: string[] }).said);
    await startWalking(page, context);
    await walkScreen(page).getByRole("button", { name: "Spoken directions" }).click();
    await expect(walkScreen(page).getByText("no English voice of its own")).toBeVisible();
    expect(await said()).toEqual([]);
    await page.evaluate(() => (speechSynthesis as unknown as { find: () => void }).find());
    await expect.poll(said).toEqual([expect.stringMatching(/^Own: /)]);
    await expect(walkScreen(page).getByText("no English voice of its own")).toHaveCount(0);
  });

  test("a position that is only roughly known says so", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await place(context, FROM, 90);
    await page.goto("/map?place=hot-n-cold&from=me");
    await expect(page.getByText("Your phone is only sure to about 90 m.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Start walking" })).toBeVisible();
  });

  test("far from campus, the way there is left to Google Maps", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await place(context, FAR_AWAY);
    await page.goto("/map?place=hot-n-cold&from=me");
    await expect(page.getByText(/outside the campus map/)).toBeVisible();
    const link = page.getByRole("link", { name: "Open in Google Maps" });
    const { lat, lon } = toGps(TO);
    await expect(link).toHaveAttribute(
      "href",
      `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat.toFixed(6)},${lon.toFixed(6)}`)}&travelmode=driving`,
    );
    await expect(link).toHaveAttribute("rel", /noopener/);
    await expect(page.getByRole("button", { name: "Start walking" })).toHaveCount(0);
  });

  test("where someone is never leaves the phone", async ({ page, context }) => {
    const sent: string[] = [];
    page.on("request", (request) => sent.push(`${request.url()} ${request.postData() ?? ""}`));
    await startWalking(page, context);
    await walkTo(context, 100);
    await expect(spoken(page)).toHaveText(/^In 190 metres/);
    const { lat, lon } = toGps(FROM);
    expect(sent.filter((line) => line.includes(lat.toFixed(3)) || line.includes(lon.toFixed(3)))).toEqual([]);
  });
});

test("a phone that will not share its position can still plan a walk", async ({ page }) => {
  await page.goto("/map?place=hot-n-cold");
  await page.getByRole("button", { name: "Directions" }).click();
  await expect(page.getByText("This page is not allowed to see your location.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await page.getByLabel("From").selectOption({ label: "Hostel 1" });
  await expect(page).toHaveURL(/place=hot-n-cold&from=hostel-1$/);
  await expect(page.locator(".plan-sum")).toContainText("5 min 360 m");
  await expect(page.locator(".steps li")).toHaveCount(ROUTE.steps.length);
  await expect(page.locator(".route-road")).toBeVisible();
});

test("a shared walk opens as it was sent, and turns round", async ({ page }) => {
  await page.goto("/map?place=hot-n-cold&from=hostel-1");
  await expect(page.getByRole("heading", { name: "Walk to Hot 'N' Cold" })).toBeVisible();
  await page.getByRole("button", { name: "Swap start and end" }).click();
  await expect(page).toHaveURL(/place=hostel-1&from=hot-n-cold$/);
  await expect(page.getByRole("heading", { name: "Walk to Hostel 1" })).toBeVisible();
  await expect(page.locator(".plan-sum")).toContainText("5 min 360 m");

  const map = page.getByRole("application");
  const before = await map.getAttribute("viewBox");
  await page.getByRole("button", { name: / onto the road/ }).click();
  await expect(map).not.toHaveAttribute("viewBox", before ?? "");
  await page.getByRole("button", { name: "Close directions" }).click();
  await expect(page).toHaveURL(/\/map\?place=hostel-1$/);
});

test("links with an unknown start, or the same place twice, fall back to the place", async ({ page }) => {
  for (const from of ["nowhere", "hot-n-cold"]) {
    await page.goto(`/map?place=hot-n-cold&from=${from}`);
    await expect(page.getByRole("heading", { name: "Hot 'N' Cold" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Directions" })).toBeVisible();
  }
});

test("an event can be found by name, and leads to its place", async ({ page }) => {
  await page.goto("/map");
  await page.getByPlaceholder("Search for a place").fill("battle of");
  await page.getByRole("button", { name: "Battle of Bands" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Shorbagh-1" })).toBeFocused();
  await page.goto("/events/battle-of-bands");
  await page.getByRole("link", { name: "Walk there" }).click();
  await expect(page.getByRole("heading", { name: "Walk to Shorbagh-1" })).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`read by a machine, ${colorScheme}`, () => {
    test.use({ colorScheme });
    test("search, planning, walking and arriving are accessible", async ({ page, context }) => {
      await page.goto("/map");
      await page.getByPlaceholder("Search for a place").fill("ba");
      expect(await audit(page)).toEqual([]);
      await page.goto("/map?place=hot-n-cold&from=hostel-1");
      await expect(page.locator(".steps li").first()).toBeVisible();
      expect(await audit(page)).toEqual([]);

      await startWalking(page, context);
      expect(await audit(page)).toEqual([]);
      await walkScreen(page).getByRole("button", { name: "Steps" }).click();
      expect(await audit(page)).toEqual([]);
      await walkTo(context, ROUTE.metres - 3);
      await expect(walkScreen(page).getByRole("button", { name: "Done" })).toBeFocused();
      expect(await audit(page)).toEqual([]);
    });
  });
}
