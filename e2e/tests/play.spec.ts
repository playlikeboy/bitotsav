import type { Page } from "@playwright/test";
import { expect, makePass, test } from "../fixtures.ts";

test("someone plays Where in BIT and gets a score", async ({ as }) => {
  const page = await as("player");
  await page.goto("/play/where");
  const map = page.getByRole("application");
  for (let left = 5; left > 0; left--) {
    await expect(page.getByRole("button", { name: `${left} left to place` })).toBeDisabled();
    const box = await map.boundingBox();
    if (!box) throw new Error("no map");
    await map.click({ position: { x: box.width / 2 + left * 9, y: box.height / 2 - left * 14 } });
  }
  await page.getByRole("button", { name: "Check my pins" }).click();
  await expect(page.getByRole("heading", { name: /\d+ out of 500/ })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/You scored \d+ out of 500 today/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Best pins" })).toBeVisible();
  await expect(
    page
      .getByRole("listitem")
      .filter({ has: page.getByText("you", { exact: true }) })
      .getByText("Map P."),
  ).toBeVisible();
});

test("a printed stamp adds a band to the animal", async ({ as }) => {
  const [admin, page] = await Promise.all([as("admin"), as("collector")]);
  await makePass(page);
  await admin.goto("/admin");
  await admin.getByRole("button", { name: "Print", exact: true }).click();
  await admin.getByRole("button", { name: "Show the posters" }).click();
  await expect(admin.locator("figure svg[data-qr]")).toHaveCount(8);
  const link = new URL((await admin.locator("figure svg[data-qr]").first().getAttribute("data-qr")) ?? "");

  await page.goto(link.pathname);
  await expect(page.getByText("Your animal has a new band")).toBeVisible();
  await page.goto(link.pathname);
  await expect(page.getByText("You already have")).toBeVisible();
  await page.goto("/play/stamps");
  await expect(page.getByText("1 of 8 found.")).toBeVisible();
  await page.goto("/wall");
  await expect(page.locator(".mural-grid .mine")).toBeVisible();

  await page.goto("/s/not-a-real-stamp");
  await expect(page.getByRole("alert")).toBeVisible();
});

test("two people battle on the dhol and someone wins", async ({ as }) => {
  test.setTimeout(75_000);
  const [one, two] = await Promise.all([as("drummerOne"), as("drummerTwo")]);
  await one.goto("/play/dhol");
  await expect(one.getByText("Waiting for one more drummer.")).toBeVisible();
  await two.goto("/play/dhol");
  const drum = (page: Page) => page.getByRole("button", { name: "Drum" });
  await expect(drum(one)).toBeEnabled({ timeout: 20_000 });
  for (let i = 0; i < 40; i++) {
    await drum(one).dispatchEvent("pointerdown");
    await one.waitForTimeout(80);
  }
  // Everyone sees who is drumming, by first name and initial.
  await expect(two.getByRole("list", { name: /Fastest for/ }).getByText("Drummer O.")).toBeVisible();
  await expect(one.getByText(/(Haldi|Geru) wins/)).toBeVisible({ timeout: 30_000 });
  await expect(two.getByText(/(Haldi|Geru) wins/)).toBeVisible();
  await expect(two.getByText(/Fastest hands: Drummer O\., \d+ taps/)).toBeVisible();
  await expect(one.getByText(/You: \d+ taps, 1st of 1/)).toBeVisible();
});
