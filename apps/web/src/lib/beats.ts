/** Beats older than this no longer count towards the speed. */
const WINDOW_MS = 3000;
/** Two beats close together are luck. It takes a few to call it a speed. */
const FEWEST = 4;

export interface Beats {
  count: number;
  /** When the last few were, newest at the end. */
  recent: readonly number[];
}

export const NO_BEATS: Beats = { count: 0, recent: [] };

export const addBeat = ({ count, recent }: Beats, at: number): Beats => ({
  count: count + 1,
  recent: [...recent.filter((beat) => at - beat < WINDOW_MS), at],
});

/** Beats a second over the last few seconds, or null when there are too few to tell. */
export function speedOf({ recent }: Beats): number | null {
  const [first, last] = [recent[0], recent.at(-1)];
  if (first === undefined || last === undefined || recent.length < FEWEST || last === first) return null;
  return ((recent.length - 1) / (last - first)) * 1000;
}
