import type { Page } from "@playwright/test";
import { expect, ORIGIN, test } from "../fixtures.ts";

async function announce(admin: Page, headline: string, opens: string): Promise<void> {
  await admin.goto("/admin");
  await admin.getByRole("button", { name: "Announcements" }).click();
  await admin.getByLabel("Headline").fill(headline);
  await admin.getByLabel("Opens").selectOption(opens);
  await expect(admin.getByRole("checkbox", { name: "Send to phones" })).toBeChecked();
  await admin.getByRole("button", { name: "Announce", exact: true }).click();
  await expect(admin.getByText("Announced.")).toBeVisible();
}

test("an alert shows on an open page at once, and waits behind the bell", async ({ page, as }) => {
  // A second try finds the alert of the first one still there, so each has its own words.
  const headline = `Food stalls are open by the lake, take ${test.info().retry + 1}`;
  await page.goto("/wall");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // The live connection opens after the page. An alert sent before that would only reach the bell.
  await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => undefined);
  await announce(await as("admin"), headline, "/map");

  const banner = page.getByRole("status").filter({ hasText: headline });
  await expect(banner).toBeVisible();
  // Another test may have sent an alert since, and the newest one takes the place of this one.
  await page.getByRole("button", { name: "Dismiss alert" }).click();
  await expect(page.getByText(headline)).toHaveCount(0);

  await page.getByRole("link", { name: "Alerts, something new" }).click();
  await expect(page.getByRole("link", { name: headline })).toHaveAttribute("href", "/map");
  await expect(page.locator(".top-dot")).toHaveCount(0);
  await page.getByRole("link", { name: headline }).click();
  await expect(page).toHaveURL(/\/map$/);
});

test("the choice of event starts is kept on the phone, with no account", async ({ page }) => {
  await page.goto("/alerts");
  await page.getByRole("button", { name: "Events I entered" }).click();
  await expect(page.getByText("so we know which events you entered")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Events I entered" })).toHaveAttribute("aria-pressed", "true");
});

/** The parts of the service worker this test reaches into. */
interface AlertWorker {
  shown: { title: string; tag: string; url: string }[];
  registration: { showNotification: (title: string, options: { tag: string; data: { url: string } }) => Promise<void> };
  pageOf: (url: string | null) => string;
}

test("a push shows its words, and only ever opens our own pages", async ({ page, context }) => {
  await page.goto("/events");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  // Headless browsers draw no notifications, so this keeps what would have been drawn.
  await worker.evaluate(() => {
    const scope = globalThis as unknown as AlertWorker;
    scope.shown = [];
    scope.registration.showNotification = async (title, { tag, data }) => void scope.shown.push({ title, tag, url: data.url });
  });
  const browser = await context.newCDPSession(page);
  const registered = new Promise<string>((resolve) => {
    browser.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
      if (registrations[0]) resolve(registrations[0].registrationId);
    });
  });
  await browser.send("ServiceWorker.enable");
  const registrationId = await registered;
  const push = (alert: Record<string, unknown> | null) =>
    browser.send("ServiceWorker.deliverPushMessage", { origin: ORIGIN, registrationId, data: alert ? JSON.stringify(alert) : "not json" });
  const shown = () => worker.evaluate(() => (globalThis as unknown as AlertWorker).shown);

  await push({ id: 7, title: "Nritya starts at 6 pm", body: "Main Stage", url: "/events/nritya" });
  await push({ id: 8, title: "Rain on day 2", body: "", url: null });
  await push(null);
  await expect.poll(shown).toEqual([
    { title: "Nritya starts at 6 pm", tag: "alert-7", url: "/events/nritya" },
    { title: "Rain on day 2", tag: "alert-8", url: "/alerts" },
    { title: "Bitotsav", tag: "alert-0", url: "/alerts" },
  ]);
  const opened = await worker.evaluate(() => {
    const { pageOf } = globalThis as unknown as AlertWorker;
    return ["/map?place=x", "//evil.example/x", "https://evil.example/x", "javascript:alert(1)", null].map(pageOf);
  });
  expect(opened).toEqual([`${ORIGIN}/map?place=x`, ...Array.from({ length: 4 }, () => `${ORIGIN}/alerts`)]);
});
