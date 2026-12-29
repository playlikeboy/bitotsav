export const ROLES = ["attendee", "crew", "admin"] as const;
export type Role = (typeof ROLES)[number];
/** What an admin can make someone. Admins themselves come from a server setting, never from a screen. */
export const GIVEN_ROLES = ["attendee", "crew"] as const satisfies readonly Role[];

/** `day` opens the campus gate. `night` also opens the arena. */
export const TIERS = ["day", "night"] as const;
export type Tier = (typeof TIERS)[number];

export const PASS_STATUSES = ["active", "waitlist", "revoked"] as const;
export type PassStatus = (typeof PASS_STATUSES)[number];

export const ZONES = ["campus", "arena"] as const;
export type Zone = (typeof ZONES)[number];

export const ZONE_LABELS: Record<Zone, string> = {
  campus: "Main gate",
  arena: "Night arena",
};

export const ZONE_TIERS: Record<Zone, readonly Tier[]> = {
  campus: ["day", "night"],
  arena: ["night"],
};

export const CATEGORIES = ["Flagship", "Formal", "Informal"] as const;
export type Category = (typeof CATEGORIES)[number];

export const EVENT_STATUSES = ["scheduled", "live", "delayed", "done", "cancelled"] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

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
