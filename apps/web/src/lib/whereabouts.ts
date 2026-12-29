import { distance, locate, metresToCampus, type Spot } from "@bitotsav/shared";
import { useCallback, useEffect, useState } from "react";

export interface Fix {
  at: Spot;
  /** The phone is within this many metres of the spot. */
  accuracy: number;
  /** The way someone is walking, or null while they stand still. */
  heading: number | null;
}

export type Where =
  | { state: "off" | "looking" | "denied" | "none" }
  /** Found, but not on the campus map. */
  | { state: "away"; metres: number }
  | ({ state: "found" } & Fix);

export interface Whereabouts {
  where: Where;
  /** The last reading is old, so it may no longer be true. */
  isQuiet: boolean;
  start: () => void;
  stop: () => void;
}

const WALKING_METRES_PER_SECOND = 0.5;
const FIRST_FIX_MS = 20_000;
const QUIET_MS = 45_000;

function readFix({ coords }: GeolocationPosition): Where {
  const { latitude, longitude, accuracy, heading, speed } = coords;
  const at = locate(latitude, longitude);
  if (!at) return { state: "away", metres: metresToCampus(latitude, longitude) };
  // A phone that is not moving reports whatever way it last guessed.
  const isWalking = (speed ?? 0) > WALKING_METRES_PER_SECOND && heading !== null && !Number.isNaN(heading);
  return { state: "found", at, accuracy, heading: isWalking ? heading : null };
}

/**
 * Follows the phone's position, on this phone only: nothing here is ever sent anywhere.
 * It asks for permission when `start` is called, and starts by itself only when the
 * permission was given before.
 */
export function useWhereabouts(): Whereabouts {
  const [where, setWhere] = useState<Where>({ state: "off" });
  const [isQuiet, setIsQuiet] = useState(false);
  /** Zero is off. Every new number is a fresh try. */
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!attempt) return undefined;
    if (!("geolocation" in navigator)) {
      setWhere({ state: "none" });
      return undefined;
    }
    let quiet: ReturnType<typeof setTimeout>;
    setWhere({ state: "looking" });
    const watch = navigator.geolocation.watchPosition(
      (position) => {
        clearTimeout(quiet);
        quiet = setTimeout(() => setIsQuiet(true), QUIET_MS);
        setIsQuiet(false);
        setWhere(readFix(position));
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) return setWhere({ state: "denied" });
        // An old position is still worth more than none.
        setIsQuiet(true);
        setWhere((last) => (last.state === "found" ? last : { state: "none" }));
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: FIRST_FIX_MS },
    );
    return () => {
      clearTimeout(quiet);
      navigator.geolocation.clearWatch(watch);
    };
  }, [attempt]);

  const isWatching = where.state === "looking" || where.state === "found" || where.state === "away";
  const start = useCallback(() => {
    if (!isWatching) setAttempt((last) => last + 1);
  }, [isWatching]);
  const stop = useCallback(() => {
    setAttempt(0);
    setWhere({ state: "off" });
    setIsQuiet(false);
  }, []);

  useEffect(() => {
    let isGone = false;
    // Safari before 16 has no permissions API, and there people press the button.
    void navigator.permissions
      ?.query({ name: "geolocation" })
      .then(({ state }) => {
        if (state === "granted" && !isGone) setAttempt((last) => last || 1);
      })
      .catch(() => undefined);
    return () => {
      isGone = true;
    };
  }, []);

  return { where, isQuiet, start, stop };
}

/** The same spot until someone has moved far enough for walking times to change. */
export function useSettled(at: Spot | null, metres: number): Spot | null {
  const [kept, setKept] = useState(at);
  const hasMoved = at && kept ? distance(at, kept) > metres : at !== kept;
  if (hasMoved) setKept(at);
  return hasMoved ? at : kept;
}
