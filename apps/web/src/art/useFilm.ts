import { type RefObject, useEffect, useRef } from "react";

/** Slow enough for a cheap phone in a crowd, fast enough to look smooth. */
const FRAME_MS = 1000 / 30;
/** A very slow frame moves the film on by this much at most, so that nothing jumps far. */
const LONGEST_STEP_MS = 200;
const MAX_DENSITY = 2;
/** A drawing this close to the screen gets ready. */
const SOON = "10%";

export interface Frame {
  width: number;
  height: number;
  /** Time that has played, not counting pauses. */
  seconds: number;
}

/** Paints one frame. Keep it outside the component, so that it stays the same function. */
export type Draw = (pen: CanvasRenderingContext2D, frame: Frame) => void;

interface FilmOptions {
  /** Stops for good after this many seconds. */
  until?: number;
  /** Most dots for each pixel. A full screen that moves fast can do with fewer. */
  sharpness?: number;
}

/** Repaints a canvas while it is on screen, in the text colour around it. */
export function useFilm(
  draw: Draw,
  isPlaying: boolean,
  { until = Number.POSITIVE_INFINITY, sharpness = MAX_DENSITY }: FilmOptions = {},
): RefObject<HTMLCanvasElement | null> {
  const canvas = useRef<HTMLCanvasElement>(null);
  const played = useRef(0);

  useEffect(() => {
    const screen = canvas.current;
    const pen = screen?.getContext("2d");
    if (!screen || !pen) return undefined;
    let isSeen = false;
    let request = 0;
    let last = 0;

    const show = () => {
      const { clientWidth: width, clientHeight: height } = screen;
      const density = Math.min(sharpness, devicePixelRatio);
      const [across, down] = [Math.round(width * density), Math.round(height * density)];
      if (screen.width !== across) screen.width = across;
      if (screen.height !== down) screen.height = down;
      pen.setTransform(density, 0, 0, density, 0, 0);
      pen.clearRect(0, 0, width, height);
      const ink = getComputedStyle(screen).color;
      pen.fillStyle = ink;
      pen.strokeStyle = ink;
      pen.lineCap = "round";
      pen.lineJoin = "round";
      draw(pen, { width, height, seconds: played.current / 1000 });
    };
    const tick = (now: number) => {
      request = requestAnimationFrame(tick);
      const passed = now - last;
      // A little early is fine, or a 60 Hz screen would skip two frames instead of one.
      if (passed < FRAME_MS - 4) return;
      last = now;
      played.current += Math.min(passed, LONGEST_STEP_MS);
      show();
      if (played.current / 1000 > until) cancelAnimationFrame(request);
    };
    const restart = () => {
      cancelAnimationFrame(request);
      // The time on pause does not count.
      last = performance.now();
      if (isSeen && isPlaying && played.current / 1000 <= until) request = requestAnimationFrame(tick);
    };

    // Nothing is painted, or even worked out, until the visitor is about to see it.
    const refresh = () => {
      if (isSeen) show();
    };
    const size = new ResizeObserver(refresh);
    const sight = new IntersectionObserver(
      ([entry]) => {
        isSeen = entry?.isIntersecting ?? false;
        refresh();
        restart();
      },
      { rootMargin: SOON },
    );
    size.observe(screen);
    sight.observe(screen);
    return () => {
      cancelAnimationFrame(request);
      size.disconnect();
      sight.disconnect();
    };
  }, [draw, isPlaying, until, sharpness]);

  return canvas;
}
