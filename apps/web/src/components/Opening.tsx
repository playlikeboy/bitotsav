import { type ComponentType, useCallback, useEffect, useLayoutEffect, useState } from "react";
import { Logo } from "../art/Logo.tsx";
import type { Reel } from "../film/opening.ts";
import type { Cue } from "../film/timeline.ts";
import { loadFilm, rememberFilm } from "../lib/opening.ts";
import "../styles/film.css";

/** On a slow line the page is worth more than the film. It gets another chance next time. */
const LONGEST_WAIT_MS = 2500;
const FADE_MS = 240;

interface Place {
  left: number;
  top: number;
  width: number;
}

/** Where the logo of the page is, so that the film can end on exactly the same spot. */
function useLogoPlace(): Place | undefined {
  const [place, setPlace] = useState<Place>();
  useLayoutEffect(() => {
    const measure = () => {
      const box = document.querySelector(".wall-words .logo")?.getBoundingClientRect();
      if (box) setPlace({ left: box.left, top: box.top, width: box.width });
    };
    measure();
    addEventListener("resize", measure);
    // The words below the logo push it up when their font arrives.
    document.fonts.ready.then(measure);
    return () => removeEventListener("resize", measure);
  }, []);
  return place;
}

/** Scrolling, or any key, means the visitor wants the page. A tap is handled by the film itself. */
function useImpatience(leave: () => void): void {
  useEffect(() => {
    const signals = ["wheel", "touchmove", "keydown"] as const;
    for (const signal of signals) addEventListener(signal, leave, { passive: true });
    return () => {
      for (const signal of signals) removeEventListener(signal, leave);
    };
  }, [leave]);
}

interface OpeningProps {
  /** The film is about to uncover the page. */
  onUncover: () => void;
  onEnd: () => void;
}

/** The title sequence. It lies over the page, which is finished and working underneath. */
export function Opening({ onUncover, onEnd }: OpeningProps) {
  const [Film, setFilm] = useState<ComponentType<Reel>>();
  const [cue, setCue] = useState<Cue>("dark");
  const [isLeaving, setIsLeaving] = useState(false);
  const place = useLogoPlace();

  useEffect(() => {
    let isOver = false;
    const giveUp = () => {
      if (isOver) return;
      isOver = true;
      onEnd();
    };
    const tooLate = setTimeout(giveUp, LONGEST_WAIT_MS);
    loadFilm().then(({ default: loaded }) => {
      if (isOver) return;
      clearTimeout(tooLate);
      setFilm(() => loaded);
      rememberFilm();
    }, giveUp);
    return () => {
      isOver = true;
      clearTimeout(tooLate);
    };
  }, [onEnd]);

  const leave = useCallback(() => {
    rememberFilm();
    onUncover();
    setIsLeaving(true);
    setTimeout(onEnd, FADE_MS);
  }, [onUncover, onEnd]);
  useImpatience(leave);

  const change = useCallback(
    (next: Cue) => {
      setCue(next);
      if (next === "end") onUncover();
    },
    [onUncover],
  );

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: every key ends the film, see `useImpatience`
    // biome-ignore lint/a11y/noStaticElementInteractions: the whole film is a second, larger Skip button
    <div className="film" data-cue={cue} data-leaving={isLeaving || undefined} onClick={leave}>
      {Film && <Film onCue={change} onEnd={onEnd} />}
      <div className="film-words" aria-hidden="true">
        <p className="film-presents">BIT Mesra presents</p>
        <p className="film-line">In spring, the forest catches fire</p>
        {place && (
          <div className="film-name" style={place}>
            <Logo hasYear isCombed className="logo-grows" />
            <p className="theme-word" lang="hi">
              जंगल की आग
            </p>
          </div>
        )}
      </div>
      <div className="film-bar" />
      <div className="film-bar film-bar-low" />
      <button type="button" className="film-skip">
        Skip
        <span className="sr-only"> the opening</span>
      </button>
    </div>
  );
}
