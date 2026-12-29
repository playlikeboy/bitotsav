import { type Announcement, type FestEvent, type FestSettings, type Me, niceTime, type SquadView } from "@bitotsav/shared";
import { useSyncExternalStore } from "react";
import { serverNow } from "./clock.ts";
import { type Entry, useApi } from "./store.ts";

export interface Now {
  settings: Pick<FestSettings, "helpEmail" | "editionName" | "startDate" | "days" | "passesOpen">;
  arena: "quiet" | "busy" | "full";
  /** News only. Event starts are on the alerts page. */
  announcements: Announcement[];
  /** The newest alert of any kind, or 0. Newer than the last one read means the bell has a dot. */
  newestAlert: number;
  serverTime: number;
  turnstileKey: string;
  pushKey: string;
}

export { eventWindow, niceTime } from "@bitotsav/shared";

type Loaded<T> = Entry<T> & { reload: () => void };

export const useNow = (): Loaded<Now> => useApi<Now>("/now");
export const useEvents = (): Loaded<FestEvent[]> => useApi<FestEvent[]>("/events");
/** `undefined` while unknown, `null` when signed out. */
export const useMe = (): Loaded<Me | null> => useApi<Me | null>("/auth/me");

export function useSquad(): Loaded<SquadView | null> {
  const { data: me } = useMe();
  return useApi<SquadView | null>(me ? "/squad" : null);
}

const IST_OFFSET_MS = 19_800_000;
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

export const timeRange = (event: Pick<FestEvent, "startsAt" | "endsAt">): string => `${niceTime(event.startsAt)} to ${niceTime(event.endsAt)}`;

const dateFormat = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export const dayLabel = (day: number, startDate: string | null | undefined): string =>
  startDate ? dateFormat.format(Date.parse(startDate) + (day - 1) * DAY_MS) : `Day ${day}`;

export function festDates({ startDate, days }: Pick<FestSettings, "startDate" | "days">): string | null {
  if (!startDate) return null;
  const format = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const start = Date.parse(startDate);
  return format.formatRange(start, start + (days - 1) * DAY_MS);
}

/** Whole days until day 1 in India, or null when unknown or already started. */
export function daysToGo(startDate: string | null | undefined, now = serverNow()): number | null {
  if (!startDate) return null;
  const left = Math.ceil((Date.parse(`${startDate}T00:00:00Z`) - IST_OFFSET_MS - now) / DAY_MS);
  return left > 0 ? left : null;
}

/** True from the midnight after the last day. */
export const isOver = ({ startDate, days }: Pick<FestSettings, "startDate" | "days">, now = serverNow()): boolean =>
  startDate !== null && now >= Date.parse(`${startDate}T00:00:00Z`) - IST_OFFSET_MS + days * DAY_MS;

export const teamSize = ({ teamMin, teamMax }: Pick<FestEvent, "teamMin" | "teamMax">): string => {
  if (teamMax === 1) return "Solo";
  return teamMin === teamMax ? `Teams of ${teamMin}` : `${teamMin} to ${teamMax} people`;
};

const agoFormat = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
export function ago(at: number, now = serverNow()): string {
  const minutes = Math.round((at - now) / MINUTE_MS);
  if (minutes > -60) return agoFormat.format(minutes, "minute");
  if (minutes > -1440) return agoFormat.format(Math.round(minutes / 60), "hour");
  return agoFormat.format(Math.round(minutes / 1440), "day");
}

const SAVED_KEY = "saved-events";
let savedIds: readonly string[] | undefined;
const savedListeners = new Set<() => void>();

const readIds = (): readonly string[] => {
  if (savedIds) return savedIds;
  try {
    savedIds = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "[]") as string[];
  } catch {
    savedIds = [];
  }
  return savedIds;
};

function toggleSaved(id: string) {
  const ids = readIds();
  savedIds = ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(savedIds));
  } catch {
    // Kept for this visit only.
  }
  for (const listener of savedListeners) listener();
}

/** Starred events live on this phone, so planning a day needs no account. */
export function useSavedEvents(): { ids: readonly string[]; toggle: (id: string) => void } {
  const ids = useSyncExternalStore((listener) => {
    savedListeners.add(listener);
    return () => savedListeners.delete(listener);
  }, readIds);
  return { ids, toggle: toggleSaved };
}
