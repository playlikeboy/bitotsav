import { useCallback, useRef } from "react";
import { useIsStill } from "../lib/motion.ts";
import { drawNight, setNight } from "./night.ts";
import { useScrubbed } from "./useScrubbed.ts";

const NIGHT = { set: setNight, draw: drawNight };
/** The moment to show when nothing may move. */
const STILL_AT = 0.6;

/** 0 when the picture comes in at the bottom of the screen, 1 when it has left at the top. */
function passing(picture: Element | null): number {
  if (!picture) return 0;
  const { top, height } = picture.getBoundingClientRect();
  return Math.min(1, Math.max(0, (innerHeight - top) / (innerHeight + height)));
}

/** The night show. The lights turn, and the herd arrives, while the page is scrolled. */
export default function NightScene() {
  const frame = useRef<HTMLDivElement>(null);
  const isStill = useIsStill();
  const now = useCallback(() => (isStill ? STILL_AT : passing(frame.current)), [isStill]);
  const canvas = useScrubbed(NIGHT, now);
  return (
    <div ref={frame} className="scene">
      <canvas ref={canvas} className="scene" aria-hidden="true" />
    </div>
  );
}
