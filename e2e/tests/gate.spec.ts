import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type Browser, chromium } from "@playwright/test";
import encodeQR from "qr";
import { expect, makePass, ORIGIN, readPass, scan, signIn, test, verdict } from "../fixtures.ts";
import { STATE_DIR } from "../people.ts";

test("a pass opens the gate once, and again after going out", async ({ as }) => {
  const [phone, gate] = await Promise.all([as("gateOne"), as("crew")]);
  const code = await makePass(phone);
  await gate.goto("/crew");

  await scan(gate, code);
  await expect(verdict(gate)).toContainText("Let them in");
  await expect(verdict(gate)).toContainText("Gate One");
  await expect(verdict(gate)).toBeHidden();
  await expect(phone.getByText("You are checked in at the night arena.")).toBeVisible({ timeout: 25_000 });

  await scan(gate, await readPass(phone));
  await expect(verdict(gate)).toContainText("Already inside");
  await verdict(gate).click();

  await gate.getByRole("button", { name: "Going out" }).click();
  await scan(gate, await readPass(phone));
  await expect(verdict(gate)).toContainText("Out");
  await expect(verdict(gate)).toBeHidden();

  await gate.getByRole("button", { name: "Coming in" }).click();
  await scan(gate, await readPass(phone));
  await expect(verdict(gate)).toContainText("Let them in");
  await expect(verdict(gate)).toBeHidden();
});

test("a changed code is refused, and the typed code works when a phone dies", async ({ as }) => {
  const [phone, gate] = await Promise.all([as("gateTwo"), as("crew")]);
  const code = await makePass(phone);
  await gate.goto("/crew");

  const last = code.at(-1) === "0" ? "1" : "0";
  await scan(gate, code.slice(0, -1) + last);
  await expect(verdict(gate)).toContainText(/Fake pass|Not a pass/);
  await verdict(gate).click();

  await scan(gate, (await phone.locator(".ticket-code").textContent()) ?? "");
  await expect(verdict(gate)).toContainText("Let them in");
  await expect(verdict(gate)).toContainText("Gate Two");
});

test("moving a pass to a new phone stops the old one", async ({ as }) => {
  const [oldPhone, newPhone, gate] = await Promise.all([as("mover"), as("mover"), as("crew")]);
  await makePass(oldPhone);
  await newPhone.goto("/pass");
  await newPhone.getByRole("button", { name: "Move my pass to this phone" }).click();
  const fresh = await readPass(newPhone);
  await gate.goto("/crew");

  await scan(gate, await readPass(oldPhone));
  await expect(verdict(gate)).toContainText("Pass has moved");
  await verdict(gate).click();
  await scan(gate, fresh);
  await expect(verdict(gate)).toContainText("Let them in");
});

test("the gate works with no signal and reports back later", async ({ as }) => {
  const [phone, gate, admin] = await Promise.all([as("gateThree"), as("crewOffline"), as("admin")]);
  const code = await makePass(phone);
  await gate.goto("/crew");
  await expect(gate.getByText("Works with no signal.")).toBeVisible();

  await gate.context().setOffline(true);
  await scan(gate, code);
  await expect(verdict(gate)).toContainText("Let them in");
  await expect(verdict(gate)).toBeHidden();
  await expect(gate.getByText("1 scan is waiting for a signal.")).toBeVisible();
  await scan(gate, code);
  await expect(verdict(gate)).toContainText("Already inside");
  await verdict(gate).click();

  await gate.context().setOffline(false);
  await expect(gate.getByText("waiting for a signal")).toBeHidden({ timeout: 20_000 });
  await phone.reload();
  await expect(phone.getByText("You are checked in at the night arena.")).toBeVisible();
  await admin.goto("/admin");
  await expect(admin.getByText("Nothing to check.")).toBeVisible();
});

test("a gate whose server is down checks typed codes against its saved list", async ({ as }) => {
  const [phone, gate] = await Promise.all([as("gateFour"), as("crewBroken")]);
  await makePass(phone);
  const typed = (await phone.locator(".ticket-code").textContent()) ?? "";
  await gate.goto("/crew");
  await expect(gate.getByText("Works with no signal.")).toBeVisible();
  // A campus login page answers every request with its own HTML.
  await gate.route("**/api/crew/s*", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Log in to Wi-Fi</h1>" }));

  await scan(gate, "00000000");
  await expect(verdict(gate)).toContainText("No such pass");
  await verdict(gate).click();
  await scan(gate, "BW1:00000000:MADEUPSIGN");
  await expect(verdict(gate)).toContainText("No such pass");
  await verdict(gate).click();
  // A typed code can be copied, so on its own it lets people out and not in.
  await scan(gate, typed);
  await expect(verdict(gate)).toContainText("With no signal the arena can only take the code on a phone.");
  await verdict(gate).click();
  await gate.getByRole("button", { name: "Going out" }).click();
  await scan(gate, typed);
  await expect(verdict(gate)).toContainText("Out");
  await expect(verdict(gate)).toContainText("Gate F.");
  await expect(verdict(gate)).toContainText("Match the name to their college ID");
  await verdict(gate).click();

  await gate.unroute("**/api/crew/s*");
  await expect(gate.getByText("waiting for a signal")).toBeHidden({ timeout: 20_000 });

  // Signing out leaves no names behind on the volunteer's phone.
  await gate.goto("/me");
  await gate.getByRole("button", { name: "Sign out" }).click();
  await expect(gate).toHaveURL(/\/$/);
  const saved = await gate.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open("keyval-store");
        open.onsuccess = () => {
          const keys = open.result.transaction("keyval").objectStore("keyval").getAllKeys();
          keys.onsuccess = () => resolve(keys.result);
        };
      }),
  );
  expect(saved).not.toContain("gate-bundle");
});

/** One still frame of a QR code, in the raw video format Chrome's pretend camera plays. */
function cameraFile(text: string): string {
  const [width, height, scale] = [640, 480, 8];
  const cells = encodeQR(text, "raw", { ecc: "low", border: 4 });
  const left = Math.floor((width - cells.length * scale) / 2);
  const top = Math.floor((height - cells.length * scale) / 2);
  const luma = Buffer.alloc(width * height, 255);
  cells.forEach((line, y) => {
    line.forEach((isDark, x) => {
      if (!isDark) return;
      for (let dy = 0; dy < scale; dy++) luma.fill(0, (top + y * scale + dy) * width + left + x * scale, (top + y * scale + dy) * width + left + (x + 1) * scale);
    });
  });
  const frame = Buffer.concat([Buffer.from("FRAME\n"), luma, Buffer.alloc((width * height) / 2, 128)]);
  const folder = fileURLToPath(STATE_DIR);
  mkdirSync(folder, { recursive: true });
  const file = `${folder}camera.y4m`;
  writeFileSync(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`), frame, frame]));
  return file;
}

test("the camera reads a code", async ({ launchOptions, contextOptions }) => {
  const file = cameraFile("BW1:ABCDEFGH:AAAAAAAAAA");
  const browser: Browser = await chromium.launch({
    ...launchOptions,
    args: [...(launchOptions.args ?? []), "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${file}`],
  });
  const context = await browser.newContext({ ...contextOptions, permissions: ["camera"] });
  await signIn(context, "crewCamera");
  const gate = await context.newPage();
  await gate.goto(`${ORIGIN}/crew`);
  await gate.getByRole("button", { name: "Start the camera" }).click();
  await expect(verdict(gate)).toContainText("Fake pass", { timeout: 15_000 });
  await browser.close();
});
