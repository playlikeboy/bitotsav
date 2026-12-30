import { type ComponentType, type MouseEvent, type RefObject, type SyntheticEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bloom } from "../art/Bloom.tsx";
import { Logo } from "../art/Logo.tsx";
import type { FilmProps } from "../film/Film.tsx";
import type { Cue } from "../film/timeline.ts";
import { buzz } from "../lib/feel.ts";
import { loadFilm, rememberFilm } from "../lib/opening.ts";
import "../styles/film.css";
import { Icon } from "./icons.tsx";
import { useFilmSound } from "./useFilmSound.ts";

/** On a slow line the page is worth more than the film. It gets another chance next time. */
const LONGEST_WAIT_MS = 2500;
const FADE_MS = 240;
/** The big drum, for the hand. */
const DRUM_MS = 30;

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

/** Keys that work the buttons, the phone or a screen reader, and say nothing about the film. */
const isForSomethingElse = ({ key, target }: KeyboardEvent) =>
  /^(Tab|Shift|Control|Alt|Meta|CapsLock|Insert|Audio.*|Volume.*)$/.test(key) || (target instanceof HTMLButtonElement && (key === "Enter" || key === " "));

/** A finger that taps moves a little too. */
const SCROLL_PIXELS = 12;

/** Scrolling, or a key, means the visitor wants the page. A tap is handled by the film itself. */
function useImpatience(leave: () => void): void {
  useEffect(() => {
    let from = 0;
    const onKey = (event: KeyboardEvent) => {
      if (!isForSomethingElse(event)) leave();
    };
    const onTouch = ({ touches }: TouchEvent) => {
      from = touches[0]?.clientY ?? 0;
    };
    const onDrag = ({ touches }: TouchEvent) => {
      if (Math.abs((touches[0]?.clientY ?? from) - from) > SCROLL_PIXELS) leave();
    };
    addEventListener("wheel", leave, { passive: true });
    addEventListener("touchstart", onTouch, { passive: true });
    addEventListener("touchmove", onDrag, { passive: true });
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("wheel", leave);
      removeEventListener("touchstart", onTouch);
      removeEventListener("touchmove", onDrag);
      removeEventListener("keydown", onKey);
    };
  }, [leave]);
}

/** While the film is up, the page under it can be neither reached nor read. Afterwards the focus goes back to where it was. */
function useModal(): RefObject<HTMLDialogElement | null> {
  const box = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = box.current;
    dialog?.showModal();
    // The dialog itself, so that no button looks chosen before anyone has pressed a key.
    dialog?.focus();
    return () => dialog?.close();
  }, []);
  return box;
}

interface OpeningProps {
  /** The film is about to uncover the page. */
  onUncover: () => void;
  onEnd: () => void;
}

/** The title sequence. It lies over the page, which is finished and working underneath. */
export function Opening({ onUncover, onEnd }: OpeningProps) {
  const [Film, setFilm] = useState<ComponentType<FilmProps>>();
  const [cue, setCue] = useState<Cue>("presents");
  const [isLeaving, setIsLeaving] = useState(false);
  const place = useLogoPlace();
  const { phase, startLoud, onTime, stop, letRing } = useFilmSound();
  const box = useModal();
  const hasLeft = useRef(false);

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
    if (hasLeft.current) return;
    hasLeft.current = true;
    rememberFilm();
    onUncover();
    stop();
    setIsLeaving(true);
    setTimeout(onEnd, FADE_MS);
  }, [onUncover, onEnd, stop]);
  useImpatience(leave);

  const change = useCallback(
    (next: Cue) => {
      setCue(next);
      if (next === "name" || next === "end") buzz(DRUM_MS);
      if (next === "end") onUncover();
    },
    [onUncover],
  );

  const finish = useCallback(() => {
    letRing();
    onEnd();
  }, [letRing, onEnd]);
  // The back gesture of a phone asks a dialog to close.
  const close = (event: SyntheticEvent) => {
    event.preventDefault();
    leave();
  };

  const isAsking = phase === "asking";
  useEffect(() => {
    // The button that had the focus is gone.
    if (!isAsking && document.activeElement === document.body) box.current?.focus();
  }, [isAsking, box]);
  const skip = (event: MouseEvent) => {
    event.stopPropagation();
    leave();
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: every key ends the film, see `useImpatience`
    <dialog
      ref={box}
      className="film"
      aria-label="The opening"
      tabIndex={-1}
      data-cue={cue}
      data-leaving={isLeaving || undefined}
      // The whole film is a second, larger button. It starts the sound, and later it skips.
      onClick={isAsking ? startLoud : leave}
      onCancel={close}
    >
      {Film && phase === "playing" && <Film onCue={change} onEnd={finish} onTime={onTime} />}
      <div className="film-words" aria-hidden="true">
        {isAsking && <Bloom stage="blaze" isCombed className="film-bloom" />}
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
      {isAsking && (
        <button type="button" className="film-sound" data-quiet>
          <Icon name="voice" />
          Start with sound
        </button>
      )}
      <button type="button" className="film-skip" onClick={skip}>
        Skip
        <span className="sr-only"> the opening</span>
      </button>
    </dialog>
  );
}
