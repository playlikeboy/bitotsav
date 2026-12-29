import type { Appearance } from "./names.ts";

/** `all` adds up the XP from every game and stamp. */
export const GAME_BOARDS = ["all", "dhol", "where", "stamps"] as const;
export type GameBoardId = (typeof GAME_BOARDS)[number];

export const BOARD_SPANS = ["today", "fest"] as const;
export type BoardSpan = (typeof BOARD_SPANS)[number];

export interface BoardRow extends Appearance {
  /** People with the same score share a place, and the next place is skipped: 1, 2, 2, 4. */
  place: number;
  score: number;
  /** Dhol only: most taps in one battle. It settles ties. */
  best: number | null;
  isYou: boolean;
}

export interface GameBoard {
  rows: BoardRow[];
  /** Your own row, also when you are below the rows shown. Null when signed out or without a score. */
  you: BoardRow | null;
  /** Everyone with a score, not only the rows shown. */
  players: number;
}

export interface Standing {
  score: number;
  /** Higher wins when scores are level. Zero where ties stay ties. */
  tieBreak: number;
}

export const isAhead = (a: Standing, b: Standing): boolean => a.score > b.score || (a.score === b.score && a.tieBreak > b.tieBreak);

/** Best first, each with a fair place. */
export function rank<T extends Standing>(entries: readonly T[]): (T & { place: number })[] {
  const sorted = entries.toSorted((a, b) => b.score - a.score || b.tieBreak - a.tieBreak);
  let place = 1;
  return sorted.map((entry, index) => {
    const above = sorted[index - 1];
    if (above && isAhead(above, entry)) place = index + 1;
    return { ...entry, place };
  });
}
