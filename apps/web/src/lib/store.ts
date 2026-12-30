import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { type ApiFailure, api, toFailure } from "./api.ts";
import { feel } from "./feel.ts";

/*
 * One shared copy of each GET, kept on the phone. Screens show the saved copy at once and
 * refresh behind it, so the schedule, map and pass still open with no signal.
 */
export interface Entry<T> {
  data: T | undefined;
  error: ApiFailure | undefined;
  isLoading: boolean;
}

const EMPTY: Entry<unknown> = { data: undefined, error: undefined, isLoading: false };
const PREFIX = "api:";
const FRESH_MS = 5000;
/** The server keeps shared answers for 2 seconds, so asking sooner could return the old one. */
const SETTLE_MS = 2500;
/** Staff screens hold other people's details, so they are never written to the phone. */
const isSaved = (path: string) => !path.startsWith("/crew") && !path.startsWith("/admin");

const entries = new Map<string, Entry<unknown>>();
const fetchedAt = new Map<string, number>();
const listeners = new Set<() => void>();
/** Goes up when someone signs out, so a reply still on its way is not kept for the next person. */
let owner = 0;

const readSaved = (path: string): unknown => {
  try {
    const text = localStorage.getItem(PREFIX + path);
    return text === null ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
};

const writeSaved = (path: string, data: unknown) => {
  if (!isSaved(path)) return;
  try {
    localStorage.setItem(PREFIX + path, JSON.stringify(data));
  } catch {
    // Storage is full or blocked. The app still works, only without a saved copy.
  }
};

function put(path: string, entry: Entry<unknown>) {
  entries.set(path, entry);
  for (const listener of listeners) listener();
}

function peek(path: string): Entry<unknown> {
  const known = entries.get(path);
  if (known) return known;
  const first = { ...EMPTY, data: isSaved(path) ? readSaved(path) : undefined };
  entries.set(path, first);
  return first;
}

export function setData<T>(path: string, data: T) {
  fetchedAt.set(path, Date.now());
  put(path, { data, error: undefined, isLoading: false });
  writeSaved(path, data);
}

export async function refresh(path: string) {
  if (peek(path).isLoading) return;
  put(path, { ...peek(path), isLoading: true });
  const askedBy = owner;
  try {
    const data = await api(path);
    if (askedBy === owner) setData(path, data);
  } catch (error) {
    if (askedBy !== owner) return;
    const failure = toFailure(error);
    const isSignedOut = failure.status === 401;
    put(path, { data: isSignedOut ? undefined : peek(path).data, error: failure, isLoading: false });
    if (isSignedOut && path !== "/auth/me") setData("/auth/me", null);
  }
}

/** Refreshes only what is on screen or saved, after a short random wait so phones do not stampede. */
export function refreshSoon(path: string, spreadMs = 4000) {
  if (entries.has(path)) setTimeout(() => void refresh(path), SETTLE_MS + Math.random() * spreadMs);
}

/** Refreshes everything seen so far whose path starts like this. */
export async function refreshUnder(prefix: string) {
  await Promise.all([...entries.keys()].filter((path) => path.startsWith(prefix)).map((path) => refresh(path)));
}

export function forgetEverything() {
  owner += 1;
  entries.clear();
  fetchedAt.clear();
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  } catch {
    // Nothing was saved.
  }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Pass null to wait, for example until someone has signed in. */
export function useApi<T>(path: string | null): Entry<T> & { reload: () => void } {
  const entry = useSyncExternalStore(subscribe, () => (path ? peek(path) : EMPTY)) as Entry<T>;
  useEffect(() => {
    if (path && Date.now() - (fetchedAt.get(path) ?? 0) > FRESH_MS) void refresh(path);
  }, [path]);
  const reload = useCallback(() => {
    if (path) void refresh(path);
  }, [path]);
  return { ...entry, reload };
}

/** Keeps one path current while its page is in front of someone. */
export function useRefreshEvery(path: string | null, everyMs: number) {
  useEffect(() => {
    if (!path) return undefined;
    const update = () => {
      if (!document.hidden && navigator.onLine) void refresh(path);
    };
    const timer = setInterval(update, everyMs);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [path, everyMs]);
}

export interface Action<A extends unknown[]> {
  run: (...args: A) => Promise<boolean>;
  isBusy: boolean;
  error: ApiFailure | undefined;
  clear: () => void;
}

/** Wraps a button press: one at a time, with its error kept for the screen. Both ways it can end can be heard. */
export function useAction<A extends unknown[]>(work: (...args: A) => Promise<unknown>): Action<A> {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<ApiFailure>();
  const run = async (...args: A) => {
    setIsBusy(true);
    setError(undefined);
    try {
      await work(...args);
      feel("good");
      return true;
    } catch (caught) {
      setError(toFailure(caught));
      feel("bad");
      return false;
    } finally {
      setIsBusy(false);
    }
  };
  return { run, isBusy, error, clear: () => setError(undefined) };
}
