import { useCallback, useEffect, useRef, useState } from "react";
import { canPlayUnasked, makeScore, type Score } from "../lib/score.ts";
import { isSoundOn, wakeSound } from "../lib/sound.ts";

/** Long enough to read the title and find the button. After that the film starts without sound. */
export const ASKING_MS = 4000;

const FADE_SECONDS = 0.35;

/** Most browsers keep a page silent until someone taps it, so the title waits for that tap. */
type Phase = "checking" | "asking" | "playing";

export interface FilmSound {
  phase: Phase;
  /** Has to be called from a tap. */
  startLoud: () => void;
  /** Keeps the music with the picture. */
  onTime: (seconds: number) => void;
  /** Fades the music out, for someone who leaves early. */
  stop: () => void;
  /** The film is over, and its last chord may ring out over the page. */
  letRing: () => void;
}

export function useFilmSound(): FilmSound {
  const [phase, setPhase] = useState<Phase>(() => (isSoundOn() ? "checking" : "playing"));
  const score = useRef<Score>(undefined);
  const isLoud = useRef(false);
  const mayRing = useRef(false);

  useEffect(() => {
    if (!isSoundOn()) return undefined;
    const made = makeScore();
    score.current = made;
    let isGone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    canPlayUnasked().then((can) => {
      if (isGone) return;
      isLoud.current ||= can;
      setPhase((last) => (last === "playing" || can ? "playing" : "asking"));
      timer = setTimeout(() => setPhase("playing"), ASKING_MS);
    });
    // The picture stands still while the page is out of sight, and so does the music.
    const pause = () => void (document.hidden ? wakeSound()?.suspend() : wakeSound());
    document.addEventListener("visibilitychange", pause);
    return () => {
      isGone = true;
      clearTimeout(timer);
      // Someone went to another page, or asked for less motion, in the middle of the film.
      if (!mayRing.current) made.stop(FADE_SECONDS);
      document.removeEventListener("visibilitychange", pause);
    };
  }, []);

  const startLoud = useCallback(() => {
    wakeSound();
    isLoud.current = true;
    setPhase("playing");
  }, []);
  const onTime = useCallback((seconds: number) => {
    if (isLoud.current) score.current?.follow(seconds);
  }, []);
  const stop = useCallback(() => score.current?.stop(FADE_SECONDS), []);
  const letRing = useCallback(() => {
    mayRing.current = true;
  }, []);
  return { phase, startLoud, onTime, stop, letRing };
}
