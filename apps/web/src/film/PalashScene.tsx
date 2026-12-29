import { type RefObject, useCallback } from "react";
import { drawPalash, type Stage, setStage } from "./palash.ts";
import { type Scrubbed, useScrubbed } from "./useScrubbed.ts";

/** Three lines of text and the heading. */
const WORDS = 180;
const PALASH: Scrubbed<Stage> = { set: (size, isNight, density) => setStage(size, isNight, density, WORDS), draw: drawPalash };
const PALASH_STILL: Scrubbed<Stage> = { set: (size, isNight, density) => setStage(size, isNight, density), draw: drawPalash };

/** How far a tall section has been scrolled through, from 0 to 1. */
function progressOf(section: Element | null): number {
  if (!section) return 0;
  const { top, height } = section.getBoundingClientRect();
  const room = height - innerHeight;
  return room > 0 ? Math.min(1, Math.max(0, -top / room)) : 0;
}

interface PalashSceneProps {
  /** The tall section whose scrolling winds the film. */
  section: RefObject<HTMLElement | null>;
  onProgress: (progress: number) => void;
}

/** The palash tree, moved by the scroll and by nothing else. */
export default function PalashScene({ section, onProgress }: PalashSceneProps) {
  const now = useCallback(() => progressOf(section.current), [section]);
  const canvas = useScrubbed(PALASH, now, onProgress);
  return <canvas ref={canvas} className="scene" aria-hidden="true" />;
}

/** One moment of the same film, for people who asked for less motion. */
export function PalashStill({ progress }: { progress: number }) {
  const now = useCallback(() => progress, [progress]);
  const canvas = useScrubbed(PALASH_STILL, now);
  return <canvas ref={canvas} className="scene" aria-hidden="true" />;
}
