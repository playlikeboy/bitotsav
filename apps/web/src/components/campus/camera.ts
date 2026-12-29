import { CAMPUS, swing } from "@bitotsav/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { isStill } from "../../lib/motion.ts";

export type Point = readonly [number, number];
/** West, north, east and south edges. */
export type Box = readonly [number, number, number, number];

export interface Camera {
  x: number;
  y: number;
  /** Metres across the screen. */
  span: number;
  /** The heading at the top of the screen, in degrees. */
  bearing: number;
}
export interface Size {
  width: number;
  height: number;
}

const { width: WIDTH, height: HEIGHT } = CAMPUS;
export const MIN_SPAN = 90;
export const MAX_SPAN = Math.max(WIDTH, HEIGHT) * 1.25;

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
export const onCampus = ([x, y]: Point): [number, number] => [Math.round(clamp(x, 0, WIDTH)), Math.round(clamp(y, 0, HEIGHT))];

const settle = ({ x, y, span, bearing }: Camera): Camera => ({ x: clamp(x, 0, WIDTH), y: clamp(y, 0, HEIGHT), span: clamp(span, MIN_SPAN, MAX_SPAN), bearing });

/** Turns a step on the screen into a step on the ground, which differ when the map is turned. */
export function turned([x, y]: Point, degrees: number): [number, number] {
  if (!degrees) return [x, y];
  const [sin, cos] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
  return [x * cos - y * sin, x * sin + y * cos];
}

/** Room for the pins at the edges. There is more on the right, for their labels and the buttons on the map. */
const LEFT_PIXELS = 40;
const RIGHT_PIXELS = 110;
const END_PIXELS = 130;

/** Shows all of a box, facing north. */
export function cameraFor([west, north, east, south]: Box, size: Size): Camera {
  const across = (east - west) / Math.max(80, size.width - LEFT_PIXELS - RIGHT_PIXELS);
  const metresPerPixel = Math.max(across, (south - north) / Math.max(80, size.height - END_PIXELS), MIN_SPAN / size.width);
  return { x: (west + east) / 2 + ((RIGHT_PIXELS - LEFT_PIXELS) / 2) * metresPerPixel, y: (north + south) / 2, span: metresPerPixel * size.width, bearing: 0 };
}

/** Zoom is felt as a ratio, so it is eased as one. */
const between = (from: Camera, to: Camera, part: number): Camera => ({
  x: from.x + (to.x - from.x) * part,
  y: from.y + (to.y - from.y) * part,
  span: from.span * (to.span / from.span) ** part,
  bearing: (from.bearing + swing(from.bearing, to.bearing) * part + 360) % 360,
});
const easeOut = (part: number) => 1 - (1 - part) ** 3;
const GLIDE_MS = 450;

interface Glide {
  camera: Camera;
  /** Where the camera is right now, even between two drawings. */
  read: () => Camera;
  /** Moves at once, as when a finger drags the map. */
  jump: (to: Partial<Camera>) => void;
  /** Moves smoothly, or at once when the phone is set to reduce motion. */
  glide: (to: Partial<Camera>) => void;
}

export function useCamera(size: Size): Glide {
  const [moved, setMoved] = useState<Camera | null>(null);
  const latest = useRef<Camera>(null);
  const frame = useRef(0);
  // Until someone moves the map, it shows the whole campus at any size of screen.
  const whole = { x: WIDTH / 2, y: HEIGHT / 2, span: Math.max(WIDTH, (HEIGHT * size.width) / size.height) * 1.06, bearing: 0 };
  const wholeNow = useRef(whole);
  useEffect(() => {
    wholeNow.current = whole;
  });
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const read = useCallback(() => latest.current ?? wholeNow.current, []);
  const put = useCallback((next: Camera) => {
    latest.current = next;
    setMoved(next);
  }, []);
  const jump = useCallback(
    (to: Partial<Camera>) => {
      cancelAnimationFrame(frame.current);
      put(settle({ ...read(), ...to }));
    },
    [put, read],
  );
  const glide = useCallback(
    (to: Partial<Camera>) => {
      if (isStill()) return jump(to);
      cancelAnimationFrame(frame.current);
      const from = read();
      const goal = settle({ ...from, ...to });
      const start = performance.now();
      const tick = (now: number) => {
        const part = clamp((now - start) / GLIDE_MS, 0, 1);
        put(part === 1 ? goal : between(from, goal, easeOut(part)));
        if (part < 1) frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    },
    [jump, put, read],
  );
  return { camera: moved ?? whole, read, jump, glide };
}
