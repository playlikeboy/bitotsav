import { expect, test } from "../fixtures.ts";

test("news and changes reach a phone that is already open", async ({ as, page }) => {
  const admin = await as("admin");
  await page.goto("/events/en-chessant");
  await expect(page.getByRole("heading", { level: 1, name: "En Chessant" })).toBeVisible();

  await admin.goto("/admin");
  await admin.getByRole("button", { name: "Events", exact: true }).click();
  await admin.getByRole("button", { name: "En Chessant" }).click();
  await admin.getByLabel("Status").selectOption("delayed");
  await admin.getByLabel("Note shown on the event").fill("Starts at 10 because of rain");
  await admin.getByRole("button", { name: "Save event" }).click();
  await expect(admin.getByText("Saved.")).toBeVisible();
  await expect(page.getByText("Starts at 10 because of rain")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Delayed")).toBeVisible();

  await admin.getByRole("button", { name: "Announcements" }).click();
  await admin.getByLabel("Headline").fill("Gates open at nine");
  await admin.getByRole("button", { name: "Announce", exact: true }).click();
  await expect(admin.getByText("Announced.")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Gates open at nine" })).toBeVisible();

  await admin.getByRole("button", { name: "Log" }).click();
  await expect(admin.getByText(/en-chessant/i).first()).toBeVisible();
});

test("an admin makes someone crew, and only then does the gate open to them", async ({ as }) => {
  const [admin, person] = await Promise.all([as("admin"), as("promoted")]);
  await person.goto("/crew");
  await expect(person.getByRole("heading", { name: "Crew only" })).toBeVisible();
  await person.goto("/admin");
  await expect(person.getByRole("heading", { name: "Admins only" })).toBeVisible();

  await admin.goto("/admin");
  await admin.getByRole("button", { name: "People" }).click();
  await admin.getByLabel("Search people").fill("promoted@");
  await admin.getByLabel("Role for New Volunteer").selectOption("crew");
  await expect(admin.getByLabel("Role for New Volunteer")).toBeEnabled();
  await person.goto("/crew");
  await expect(person.getByRole("button", { name: "Start the camera" })).toBeVisible();
});

test("a name locks when the pass is made, and the help desk can fix it", async ({ as }) => {
  const [admin, phone] = await Promise.all([as("admin"), as("misspelt")]);
  await phone.goto("/pass");
  await expect(phone.getByText("It will say Asha Kumarri.")).toBeVisible();
  await phone.getByRole("button", { name: "Make my night pass" }).click();
  await expect(phone.getByRole("heading", { name: "Asha Kumarri" })).toBeVisible();
  await phone.goto("/me");
  await expect(phone.getByLabel("Full name")).toHaveJSProperty("readOnly", true);

  await admin.goto("/admin");
  await admin.getByRole("button", { name: "People" }).click();
  await admin.getByLabel("Search people").fill("misspelt@");
  await admin.getByRole("button", { name: "Fix the name Asha Kumarri" }).click();
  await admin.getByLabel("New name for Asha Kumarri").fill("Asha Kumari");
  await admin.getByRole("button", { name: "Save name" }).click();
  await expect(admin.getByText("Asha Kumari", { exact: true })).toBeVisible();
  await phone.goto("/pass");
  await expect(phone.getByRole("heading", { name: "Asha Kumari" })).toBeVisible();
});

test("a wristband is linked at the help desk and works at the gate", async ({ as }) => {
  const [admin, phone] = await Promise.all([as("admin"), as("attacker")]);
  await phone.goto("/pass");
  await phone.getByRole("button", { name: "Make my night pass" }).click();
  const id = (await phone.locator(".ticket-code").textContent()) ?? "";

  await admin.goto("/admin");
  await admin.getByRole("button", { name: "Print", exact: true }).click();
  await admin.getByLabel("How many").fill("2");
  await admin.getByRole("button", { name: "Make wristband codes" }).click();
  const band = (await admin.locator("figure svg[data-qr]").first().getAttribute("data-qr")) ?? "";
  expect(band).toMatch(/^BW1:/);

  await admin.goto("/crew");
  await admin.getByRole("button", { name: "Link a wristband" }).click();
  await admin.getByLabel("Their pass code").fill(id);
  await admin.getByLabel("Wristband code").fill(band);
  await admin.getByRole("button", { name: "Link it" }).click();
  await expect(admin.getByText("Linked.")).toBeVisible();
  await admin.getByRole("button", { name: "Close" }).click();
  await admin.getByLabel("Pass code", { exact: true }).fill(band);
  await admin.getByRole("button", { name: "Check" }).click();
  await expect(admin.locator(".gate-result")).toContainText("Let them in");
  // The name is a script injection attempt. It must show as plain text.
  await expect(admin.locator(".gate-result")).toContainText("<img src=x onerror=alert(1)>");
  await expect(admin.locator(".gate-result img")).toHaveCount(0);
});

test("only people an admin puts on the list can make a night pass", async ({ as }) => {
  const [admin, person] = await Promise.all([as("admin"), as("hopeful")]);
  await person.goto("/pass");
  await expect(person.getByRole("heading", { name: "You do not need a pass for the day" })).toBeVisible();
  await expect(person.getByRole("button", { name: "Make my night pass" })).toHaveCount(0);

  await admin.goto("/admin");
  await admin.getByRole("button", { name: "Night pass list" }).click();
  await admin.getByLabel("Or pick a CSV or text file").setInputFiles({
    name: "hostel.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Room,Name,Email\n12,Hope Full,Hopeful@bitmesra.ac.in\n13,Someone,someone-else@bitmesra.ac.in\n"),
  });
  await expect(admin.getByLabel("Emails", { exact: true })).toHaveValue("hopeful@bitmesra.ac.in\nsomeone-else@bitmesra.ac.in");
  await admin.getByRole("button", { name: "Add 2 emails" }).click();
  await expect(admin.getByText("2 emails added.")).toBeVisible();
  await person.reload();
  await person.getByRole("button", { name: "Make my night pass" }).click();
  await expect(person.getByLabel("Your pass", { exact: true })).toBeVisible();

  await admin.getByLabel("Emails", { exact: true }).fill("hopeful@bitmesra.ac.in");
  await admin.getByRole("button", { name: "Take off the list" }).click();
  await admin.getByRole("button", { name: "Take off and cancel passes" }).click();
  await expect(admin.getByText("1 email taken off. 1 pass cancelled.")).toBeVisible();
  await admin.getByLabel("Their email").fill("hopeful@bitmesra.ac.in");
  await admin.getByRole("button", { name: "Check" }).click();
  await expect(admin.getByText("hopeful@bitmesra.ac.in is not on the list.")).toBeVisible();
  await person.reload();
  await expect(person.getByRole("heading", { name: "You do not need a pass for the day" })).toBeVisible();
});
