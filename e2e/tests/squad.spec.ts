import { expect, test } from "../fixtures.ts";

test("two friends make a squad, enter an event and win points", async ({ as }) => {
  const [leader, friend, outsider, admin] = await Promise.all([as("leader"), as("friend"), as("outsider"), as("admin")]);

  await leader.goto("/squad");
  await leader.getByLabel("Squad name").fill("Hostel Seven");
  await leader.getByRole("button", { name: "Start squad" }).click();
  await expect(leader.getByRole("heading", { level: 1, name: "Hostel Seven" })).toBeVisible();
  const code = (await leader.locator(".ticket-code").textContent()) ?? "";
  expect(code).toMatch(/^[A-Z0-9]{6}$/);

  await outsider.goto(`/squad?join=${code}`);
  await outsider.getByRole("button", { name: "Join squad" }).click();
  await expect(outsider.getByRole("alert")).toBeVisible();

  await friend.goto(`/squad?join=${code}`);
  await friend.getByRole("button", { name: "Join squad" }).click();
  await expect(friend.getByText("Squad Leader")).toBeVisible();

  // The leader's phone still remembers a squad of one. News of the friend lands halfway through picking, and the pick must survive it.
  let letNewsIn = () => {};
  const picked = new Promise<void>((resolve) => {
    letNewsIn = resolve;
  });
  await leader.route("**/api/squad", async (route) => {
    await picked;
    await route.continue();
  });
  await leader.goto("/events/survival-sprint");
  await leader.getByLabel("Squad Leader").check();
  letNewsIn();
  await expect(leader.getByLabel("Squad Friend")).toBeVisible();
  await expect(leader.getByLabel("Squad Leader")).toBeChecked();
  await expect(leader.getByRole("button", { name: "Enter this event" })).toBeDisabled();
  await leader.getByLabel("Squad Friend").check();
  await leader.getByRole("button", { name: "Enter this event" }).click();
  await expect(leader.getByText("Hostel Seven is in.")).toBeVisible();

  await admin.goto("/admin");
  await admin.getByRole("button", { name: "Events", exact: true }).click();
  await admin.getByRole("button", { name: "Survival Sprint" }).click();
  await expect(admin.getByText("Squad Friend; Squad Leader")).toBeVisible();
  await admin.getByLabel("First, 300 points").selectOption({ label: "Hostel Seven" });
  await admin.getByRole("button", { name: "Publish results" }).click();
  await expect(admin.getByText("Results are on the leaderboard.")).toBeVisible();

  await friend.goto("/leaderboard");
  await expect(friend.getByText("Hostel Seven").first()).toBeVisible();
  await expect(friend.getByText("300").first()).toBeVisible();
});
