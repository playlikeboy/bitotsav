import catalogue from "./events-2026.json" with { type: "json" };
import type { FestEvent } from "./types.ts";

/** The 2026 line-up. It seeds the database until organisers publish the new one. */
export const EVENTS_2026 = catalogue as unknown as FestEvent[];

type Slot = Pick<FestEvent, "day" | "startsAt" | "endsAt">;

const IST_OFFSET_MS = 19_800_000;
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const DAY_MINUTES = 1440;

const toMinutes = (clock: string): number => {
  const [hours = 0, minutes = 0] = clock.split(":").map(Number);
  return hours * 60 + minutes;
};

/** An event that ends before it starts runs past midnight. */
const endMinutes = ({ startsAt, endsAt }: Pick<Slot, "startsAt" | "endsAt">): number => toMinutes(endsAt) + (toMinutes(endsAt) <= toMinutes(startsAt) ? DAY_MINUTES : 0);

export const eventsOverlap = (a: Slot, b: Slot): boolean => a.day === b.day && toMinutes(a.startsAt) < endMinutes(b) && toMinutes(b.startsAt) < endMinutes(a);

/** Start and end in ms, or null until the fest has dates. Clocks are Indian time. */
export function eventWindow(event: Slot, startDate: string | null | undefined): [number, number] | null {
  if (!startDate) return null;
  const midnight = Date.parse(`${startDate}T00:00:00Z`) - IST_OFFSET_MS + (event.day - 1) * DAY_MS;
  return [midnight + toMinutes(event.startsAt) * MINUTE_MS, midnight + endMinutes(event) * MINUTE_MS];
}

const clockFormat = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC" });
/** "09:00" to "9 am". */
export const niceTime = (clock: string): string =>
  clockFormat
    .format(toMinutes(clock) * MINUTE_MS)
    .replace(":00", "")
    .toLowerCase();
