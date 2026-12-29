import { isStill } from "./motion.ts";

const SEEN_KEY = "film-seen";

/** The drawing part of the opening. It is a file of its own, so other pages never load it. */
export const loadFilm = () => import("../film/Film.tsx");

const savesData = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;

/** Once on each device, and never for someone who asked for less motion or less data. */
export function shouldPlayFilm(): boolean {
  if (isStill() || savesData()) return false;
  try {
    return localStorage.getItem(SEEN_KEY) === null;
  } catch {
    // Nothing can be remembered here, and seeing the opening on every visit would be worse than never.
    return false;
  }
}

export function rememberFilm(): void {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Private window without storage. It never played there either.
  }
}
