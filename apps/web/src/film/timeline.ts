/*
 * The opening, as numbers. Nothing here draws, so the whole film can be checked in a test.
 *
 *   0.0  Night in the sal forest. One palash petal falls, burning like an ember.
 *   1.6  It lands on an elephant, and light runs out through the sky and the comb lines.
 *   2.6  The camera pulls back from the elephant to the whole herd, and the sun comes up.
 *   4.7  The name of the fest is combed into the sky.
 *   6.6  The black bars leave, and a comb scrapes the film off the page underneath.
 */
import { ramp } from "../art/ramp.ts";

export const FILM_SECONDS = 7.8;
/** When the petal touches the elephant. */
export const LANDS_AT = 1.6;

/** The words on screen. "end" is when the page itself takes over. The music in `sound/score.py` keeps to the same times. */
export type Cue = "dark" | "presents" | "line" | "name" | "end";

const CUES: readonly (readonly [number, Cue])[] = [
  [0, "presents"],
  [1.7, "dark"],
  [2.1, "line"],
  [4.4, "dark"],
  [4.7, "name"],
  [6.6, "end"],
];

export const cueAt = (seconds: number): Cue => CUES.findLast(([from]) => seconds >= from)?.[1] ?? "dark";

/** How far along each part of the film is, from 0 to 1. */
export interface Moment {
  /** The petal, from above the frame to the elephant's back. */
  fall: number;
  /** Daylight. */
  light: number;
  /** The camera, from the elephant's shoulder to the far side of the valley. */
  pull: number;
  sun: number;
  /** The comb that scrapes the film away. */
  wipe: number;
}

export const momentAt = (seconds: number): Moment => ({
  fall: Math.min(1, Math.max(0, seconds / LANDS_AT)),
  light: ramp(LANDS_AT, 4.4, seconds),
  pull: ramp(2.5, 5, seconds),
  sun: ramp(3, 5.9, seconds),
  wipe: ramp(6.7, FILM_SECONDS, seconds),
});

/** Frames to look at, and the longest they may take on average. The first ones also build the scenery, so they do not count. */
const WARM_UP = 4;
const TRIAL = 10;
const SLOWEST_SECONDS = 0.05;

/** True when the frames since the start came so slowly that the film stutters. */
export function isTooSlow(times: readonly number[]): boolean {
  const [from, to] = [times[WARM_UP], times[WARM_UP + TRIAL]];
  return from !== undefined && to !== undefined && (to - from) / TRIAL > SLOWEST_SECONDS;
}
