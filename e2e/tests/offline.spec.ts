import { expect, makePass, readPass, test } from "../fixtures.ts";

test("the schedule, map and pass open with no signal", async ({ as }) => {
  const page = await as("offline");
  await makePass(page);
  await page.goto("/events");
  await expect(page.getByRole("heading", { name: "Battle of Bands" })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await page.context().setOffline(true);
  await page.goto("/events");
  await expect(page.getByText("No signal.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Battle of Bands" })).toBeVisible();
  await page.goto("/map");
  await expect(page.getByRole("button", { name: "MS Xerox" })).toBeVisible();
  await page.goto("/pass");
  expect(await readPass(page)).toMatch(/^BT1:/);
});
