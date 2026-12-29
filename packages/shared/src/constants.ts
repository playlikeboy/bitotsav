export const ROLES = ["attendee", "crew", "admin"] as const;
export type Role = (typeof ROLES)[number];
/** What an admin can make someone. Admins themselves come from a server setting, never from a screen. */
export const GIVEN_ROLES = ["attendee", "crew"] as const satisfies readonly Role[];

/** There is one kind of pass, for the night shows. Day events are open and need none. */
export const PASS_STATUSES = ["active", "revoked"] as const;
export type PassStatus = (typeof PASS_STATUSES)[number];

/** Places with a gate. The gate records one with every scan, so a second gate can be added later. */
export const ZONES = ["arena"] as const;
export type Zone = (typeof ZONES)[number];

export const CATEGORIES = ["Flagship", "Formal", "Informal"] as const;
export type Category = (typeof CATEGORIES)[number];

export const EVENT_STATUSES = ["scheduled", "live", "delayed", "done", "cancelled"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

/** News is written by an admin. A start is written by the clock when an event is about to begin. */
export const ALERT_KINDS = ["news", "start"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

/** Which event starts a phone wants to hear about. News reaches every phone that has alerts on. */
export const START_CHOICES = ["all", "mine", "none"] as const;
export type StartChoice = (typeof START_CHOICES)[number];

export const SQUAD_MAX = 8;
export const BIT_EMAIL_DOMAIN = "bitmesra.ac.in";
export const BIT_COLLEGE = "BIT Mesra";

/** "me+fest@x.in" and "m.e@gmail.com" reach the same inbox as "me@…", so they are one account. */
export function canonicalEmail(email: string): string {
  const at = email.lastIndexOf("@");
  const domain = email.slice(at + 1).toLowerCase();
  const local = email
    .slice(0, at)
    .toLowerCase()
    .replace(/(?<=.)\+.*$/, "");
  const isGmail = domain === "gmail.com" || domain === "googlemail.com";
  return isGmail ? `${local.replaceAll(".", "")}@gmail.com` : `${local}@${domain}`;
}

/** "Asha K." is enough to check against an ID card or brag with, and not enough to look someone up. */
export function shortName(name: string | null): string {
  const [first = "", ...rest] = (name ?? "").trim().split(/\s+/);
  const initial = [...(rest.at(-1) ?? "")][0];
  return initial ? `${first} ${initial}.` : first || "Someone";
}

export const isBitEmail = (email: string) => email.toLowerCase().endsWith(`@${BIT_EMAIL_DOMAIN}`);
