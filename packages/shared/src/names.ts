import { shortName } from "./constants.ts";

/**
 * How someone appears where strangers can see them: game boards, the Dhol battle and the big
 * screen. `short` is "Asha K.", `name` is the full name, `all` adds college and squad.
 */
export const SHOWN = ["short", "name", "all"] as const;
export type Shown = (typeof SHOWN)[number];

export interface Player {
  name: string | null;
  college: string | null;
  squad: string | null;
  shown: Shown;
}
export interface Appearance {
  name: string;
  /** College and squad, or null unless the person chose to show them. */
  detail: string | null;
}

/**
 * The forms already refuse control and direction characters. Names on a public screen are
 * cleaned once more, so an old row can never turn a line of the board back to front.
 */
const clean = (text: string | null) =>
  (text ?? "")
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();

/** The only way a name reaches a public screen. It never carries an email, phone, roll number or id. */
export function shownAs({ name, college, squad, shown }: Player): Appearance {
  const full = clean(name);
  if (shown === "short") return { name: shortName(full), detail: null };
  const detail = shown === "all" ? [clean(college), clean(squad)].filter(Boolean).join(", ") : "";
  return { name: full || shortName(null), detail: detail || null };
}
