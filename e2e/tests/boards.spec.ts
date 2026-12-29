import AxeBuilder from "@axe-core/playwright";
import type { BoardRow, GameBoard } from "@bitotsav/shared";
import type { Page } from "@playwright/test";
import { expect, PEOPLE, test } from "../fixtures.ts";

/** Plays the daily round without the map, which has its own test. */
const playWhere = (page: Page) =>
  page.evaluate(async () => {
    const round = (await (await fetch("/api/play/where")).json()) as { data: { clues: { id: string }[] } };
    const guesses = round.data.clues.map(({ id }) => ({ clueId: id, at: [500, 500] }));
    const reply = await fetch("/api/play/where", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ guesses }) });
    return reply.status;
  });

test("a full name shows on the boards only after someone chooses it", async ({ as, page: stranger }) => {
  const mine = await as("shy");
  await mine.goto("/play/where");
  // 409 when a retry finds the round already played.
  expect([200, 409]).toContain(await playWhere(mine));

  await mine.goto("/leaderboard?board=where");
  const ownRow = mine.getByRole("listitem").filter({ has: mine.getByText("you", { exact: true }) });
  await expect(ownRow).toContainText("Asha D.");
  await stranger.goto("/leaderboard?board=where");
  await expect(stranger.getByText("Asha D.")).toBeVisible();
  await expect(stranger.getByText(PEOPLE.shy.name)).toHaveCount(0);

  await mine.getByText("You appear as").click();
  await mine.getByRole("button", { name: /Full name, college and squad/ }).click();
  await expect(ownRow).toContainText("Asha Kumari Devi");
  await expect(ownRow).toContainText("BIT Mesra");
  await stranger.reload();
  await expect(stranger.getByText(PEOPLE.shy.name)).toBeVisible();

  await mine.goto("/me");
  const choice = mine.getByRole("group", { name: "How you appear in games" });
  await expect(choice.getByRole("button", { name: /Full name, college/ })).toHaveAttribute("aria-pressed", "true");
  await choice.getByRole("button", { name: /First name and initial/ }).click();
  await expect(choice.getByRole("button", { name: /First name and initial/ })).toHaveAttribute("aria-pressed", "true");
  await stranger.reload();
  await expect(stranger.getByText("Asha D.")).toBeVisible();
  await expect(stranger.getByText(PEOPLE.shy.name)).toHaveCount(0);
});

test("each board has its own address", async ({ page }) => {
  await page.goto("/play");
  await page.getByRole("link", { name: "See who leads every game" }).click();
  const boards = page.getByRole("navigation", { name: "Boards" });
  await expect(boards.getByRole("link", { name: "All games" })).toHaveAttribute("aria-current", "page");
  await boards.getByRole("link", { name: "Dhol battle" }).click();
  await page.getByRole("button", { name: "Today" }).click();
  await expect(page).toHaveURL(/\/leaderboard\?board=dhol&span=today$/);
  await page.reload();
  await expect(boards.getByRole("link", { name: "Dhol battle" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Today" })).toHaveAttribute("aria-pressed", "true");
  await boards.getByRole("link", { name: "Squads" }).click();
  await expect(page).toHaveURL(/\/leaderboard$/);
});

const LONG = "Venkatanarasimharajuvaripeta".repeat(2);
const row = (place: number, score: number, more: Partial<BoardRow> = {}): BoardRow => ({
  place,
  name: `Player ${place}`,
  detail: null,
  score,
  best: 90,
  isYou: false,
  ...more,
});
/** Names that try to break the row: very long, right to left, and in Devanagari. */
const FULL: GameBoard = {
  rows: [
    row(1, 240, { name: LONG, detail: `${LONG}, ${LONG}` }),
    row(2, 180, { name: "ליאור כהן", detail: "BIT Mesra" }),
    row(2, 180, { name: "आशा कुमारी" }),
    ...Array.from({ length: 47 }, (_, index) => row(index + 4, 150 - index * 3)),
  ],
  you: row(61, 4, { name: "Asha D.", isYou: true }),
  players: 312,
};

for (const colorScheme of ["light", "dark"] as const) {
  test(`a full board can be read in ${colorScheme} mode`, async ({ browser }) => {
    const context = await browser.newContext({ colorScheme, reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.route("**/api/play/boards/**", (route) => route.fulfill({ json: { ok: true, data: FULL } }));
    await page.goto("/leaderboard?board=dhol");
    await expect(page.getByText("You are 61st of 312.")).toBeVisible();
    await expect(page.getByRole("list", { name: "Your place" })).toContainText("Asha D.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), "sideways scroll").toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
    await context.close();
  });
}
