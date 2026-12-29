import { type Announcement, type LiveAlert, START_CHOICES, type StartChoice } from "@bitotsav/shared";
import { useSyncExternalStore } from "react";
import { useNow } from "./fest.ts";
import { type Entry, useApi } from "./store.ts";

/** News and event starts together, newest first. */
export const useAlerts = (): Entry<Announcement[]> & { reload: () => void } => useApi<Announcement[]>("/alerts");

const SEEN_KEY = "alerts-seen";
const CHOICE_KEY = "alerts-events";
const listeners = new Set<() => void>();

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const isChoice = (value: unknown): value is StartChoice => START_CHOICES.includes(value as StartChoice);
const savedChoice = read(CHOICE_KEY);
let seen = Number(read(SEEN_KEY)) || 0;
let choice: StartChoice = isChoice(savedChoice) ? savedChoice : "all";

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Kept for this visit only.
  }
  for (const listener of listeners) listener();
}

export function markAlertsSeen(id: number): void {
  if (id <= seen) return;
  seen = id;
  save(SEEN_KEY, String(id));
}

export function useHasUnread(): boolean {
  const { data: now } = useNow();
  const lastSeen = useSyncExternalStore(subscribe, () => seen);
  return (now?.newestAlert ?? 0) > lastSeen;
}

/** Which event starts this phone wants. It is kept here, so it works without an account. */
export function useStartChoice(): readonly [StartChoice, (next: StartChoice) => void] {
  const set = (next: StartChoice) => {
    choice = next;
    save(CHOICE_KEY, next);
  };
  return [useSyncExternalStore(subscribe, () => choice), set];
}

/** The same rule the server uses for pushes, for the banner on an open page. */
export function isWanted({ kind, eventIds }: LiveAlert, wanted: StartChoice, enteredIds: readonly string[]): boolean {
  if (kind === "news" || wanted === "all") return true;
  return wanted === "mine" && eventIds.some((id) => enteredIds.includes(id));
}
