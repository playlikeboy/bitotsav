import { eventMinutes, type FestEvent, niceTime } from "@bitotsav/shared";

/** The day on the home page runs from eight in the morning until two at night, in minutes after midnight. */
export const FIRST_MINUTE = 8 * 60;
export const LAST_MINUTE = 26 * 60;
export const MINUTE_STEP = 15;
/** Sunrise and sunset in Ranchi in March, to the nearest half hour. */
const SUNRISE = 6 * 60;
export const SUNSET = 18 * 60;
const MOON_DOWN = 30 * 60;

/** How far along the day, from 0 to 1. */
export const shareOf = (minute: number): number => (minute - FIRST_MINUTE) / (LAST_MINUTE - FIRST_MINUTE);
export const minuteOf = (share: number): number => FIRST_MINUTE + share * (LAST_MINUTE - FIRST_MINUTE);

/** Room at both ends of the sky, in pixels, so that the sun is never cut off. The comb below it starts there too, in landing.css. */
export const edgeOf = (width: number): number => (width >= 832 ? 68 : 36);

/** The step of the day at a point of the sky, `x` pixels from its left. */
export function minuteUnder(x: number, width: number): number {
  const edge = edgeOf(width);
  const steps = Math.round((minuteOf((x - edge) / (width - edge * 2)) - FIRST_MINUTE) / MINUTE_STEP);
  return Math.min(LAST_MINUTE - MINUTE_STEP, Math.max(FIRST_MINUTE, FIRST_MINUTE + steps * MINUTE_STEP));
}

export interface Orb {
  isMoon: boolean;
  /** 0 on the horizon, 1 at its highest. */
  height: number;
}

/** The sun until it sets, and from then on the moon, which comes up in the same place. */
export function orbAt(minute: number): Orb {
  const isMoon = minute >= SUNSET;
  const [up, down] = isMoon ? [SUNSET, MOON_DOWN] : [SUNRISE, SUNSET];
  return { isMoon, height: Math.sin(((minute - up) / (down - up)) * Math.PI) };
}

const twoDigits = (value: number) => String(value).padStart(2, "0");
export const clockAt = (minute: number): string => niceTime(`${twoDigits(Math.floor(minute / 60) % 24)}:${twoDigits(minute % 60)}`);

type Planned = Pick<FestEvent, "day" | "startsAt" | "endsAt" | "status" | "category">;

const isOn = (event: Planned, minute: number): boolean => {
  const [from, to] = eventMinutes(event);
  return event.status !== "cancelled" && from <= minute && minute < to;
};

/** Everything that is on at this minute of a fest day, headline events first. */
export const eventsAt = <T extends Planned>(events: readonly T[], day: number, minute: number): T[] =>
  events
    .filter((event) => event.day === day && isOn(event, minute))
    .toSorted((a, b) => Number(b.category === "Flagship") - Number(a.category === "Flagship") || eventMinutes(a)[0] - eventMinutes(b)[0]);

/** How many events are on in each step of the day. */
export const crowdOfDay = (events: readonly Planned[], day: number): number[] =>
  Array.from({ length: (LAST_MINUTE - FIRST_MINUTE) / MINUTE_STEP }, (_, step) => eventsAt(events, day, FIRST_MINUTE + step * MINUTE_STEP).length);
