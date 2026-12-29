import { readFileSync } from "node:fs";
import { type BrowserContext, test as base, expect, type Page } from "@playwright/test";
import { PEOPLE, PORT, TOKENS_FILE } from "./people.ts";

export type Person = keyof typeof PEOPLE;
export { expect, PEOPLE };

export const ORIGIN = `http://localhost:${PORT}`;
const tokenOf = (person: Person): string => (JSON.parse(readFileSync(TOKENS_FILE, "utf8")) as Record<Person, string>)[person];

export const cookieOf = (person: Person): string => `__Host-sid=${tokenOf(person)}`;

export async function signIn(context: BrowserContext, person: Person): Promise<void> {
  await context.addCookies([{ name: "__Host-sid", value: tokenOf(person), url: ORIGIN.replace("http:", "https:"), secure: true, httpOnly: true, sameSite: "Lax" }]);
}

interface Fixtures {
  /** Opens a new phone with this person signed in on it. */
  as: (person: Person) => Promise<Page>;
}

export const test = base.extend<Fixtures>({
  as: async ({ browser }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (person) => {
      const context = await browser.newContext();
      contexts.push(context);
      await signIn(context, person);
      return context.newPage();
    });
    await Promise.all(contexts.map((context) => context.close()));
  },
});

/** Makes a pass through the page and returns what its QR code says. */
export async function makePass(page: Page): Promise<string> {
  await page.goto("/pass");
  await page.getByRole("button", { name: "Make my night pass" }).click();
  return readPass(page);
}

export async function readPass(page: Page): Promise<string> {
  const code = page.locator("svg[data-qr]");
  await expect(code).toBeVisible();
  return (await code.getAttribute("data-qr")) ?? "";
}

/** Types into the gate field, as a USB scanner would. */
export async function scan(gate: Page, text: string): Promise<void> {
  await gate.getByLabel("Pass code").fill(text);
  await gate.getByRole("button", { name: "Check" }).click();
}

export const verdict = (gate: Page) => gate.locator(".gate-result");
