import { type RefObject, useEffect, useRef } from "react";
import { inSteps, type Size, type Steps } from "../art/sheet.ts";

/** Fewer dots than the page has. The picture moves with the thumb, so nobody can tell. */
const SHARPNESS = 1.5;
/** The picture follows the scroll with a short delay, which hides the steps of a mouse wheel. */
const SETTLE_MS = 90;
const CLOSE_ENOUGH = 0.0004;

/** Send this event to the canvas when something other than scrolling has moved the film on. */
export const WIND = "wind";

/** A film that is wound by hand. Keep it outside the component, so that it stays the same object. */
export interface Scrubbed<Stage> {
  /** Paints everything that stays the same while scrolling, once for each size and theme. */
  set: (size: Size, isNight: boolean, density: number) => Steps<Stage>;
  draw: (pen: CanvasRenderingContext2D, stage: Stage, progress: number) => void;
}

const isNight = () => document.documentElement.dataset.theme === "night";

/** Sets the stage again when its size or the colours change. The old picture stays until the new one is ready. */
function watchStage<Stage>(canvas: HTMLCanvasElement, pen: CanvasRenderingContext2D, film: Scrubbed<Stage>, show: (stage: Stage) => void): () => void {
  let stop = () => {};
  const build = () => {
    stop();
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const density = Math.min(SHARPNESS, devicePixelRatio);
    stop = inSteps(film.set({ width, height }, isNight(), density), (stage) => {
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      pen.setTransform(density, 0, 0, density, 0, 0);
      pen.lineCap = "round";
      pen.lineJoin = "round";
      show(stage);
    });
  };
  const size = new ResizeObserver(build);
  const theme = new MutationObserver(build);
  size.observe(canvas);
  theme.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => {
    stop();
    size.disconnect();
    theme.disconnect();
  };
}

/** Repaints a canvas while its film is wound, and does nothing at all in between. */
export function useScrubbed<Stage>(film: Scrubbed<Stage>, progressNow: () => number, onProgress?: (progress: number) => void): RefObject<HTMLCanvasElement | null> {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const screen = canvas.current;
    const pen = screen?.getContext("2d");
    if (!screen || !pen) return undefined;
    let stage: Stage | undefined;
    let shown = progressNow();
    let request = 0;
    let last = 0;

    const paint = () => {
      if (stage) film.draw(pen, stage, shown);
      onProgress?.(shown);
    };
    const follow = (now: number) => {
      const wanted = progressNow();
      const share = 1 - Math.exp(-Math.min(100, Math.max(1, now - last)) / SETTLE_MS);
      last = now;
      shown = Math.abs(wanted - shown) < CLOSE_ENOUGH ? wanted : shown + (wanted - shown) * share;
      paint();
      request = shown === wanted ? 0 : requestAnimationFrame(follow);
    };
    const start = () => {
      if (request || progressNow() === shown) return;
      last = performance.now();
      request = requestAnimationFrame(follow);
    };
    const release = watchStage(screen, pen, film, (next) => {
      stage = next;
      paint();
    });
    addEventListener("scroll", start, { passive: true });
    screen.addEventListener(WIND, start);
    return () => {
      cancelAnimationFrame(request);
      removeEventListener("scroll", start);
      screen.removeEventListener(WIND, start);
      release();
    };
  }, [film, progressNow, onProgress]);
  return canvas;
}
