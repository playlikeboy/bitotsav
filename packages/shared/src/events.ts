import catalogue from "./events-2026.json" with { type: "json" };
import type { FestEvent } from "./types.ts";

/** The 2026 line-up. It seeds the database until organisers publish the new one. */
export const EVENTS_2026 = catalogue as unknown as FestEvent[];

export const eventsOverlap = (a: Pick<FestEvent, "day" | "startsAt" | "endsAt">, b: Pick<FestEvent, "day" | "startsAt" | "endsAt">) =>
  a.day === b.day && toMinutes(a.startsAt) < endMinutes(b) && toMinutes(b.startsAt) < endMinutes(a);

const toMinutes = (clock: string) => {
  const [hours, minutes] = clock.split(":").map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
};

/** An event that ends before it starts runs past midnight. */
const endMinutes = ({ startsAt, endsAt }: Pick<FestEvent, "startsAt" | "endsAt">) => toMinutes(endsAt) + (toMinutes(endsAt) <= toMinutes(startsAt) ? 1440 : 0);
