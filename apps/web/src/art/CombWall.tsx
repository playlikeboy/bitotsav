import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { isStill } from "../lib/motion.ts";

const INK = "#2a0d1c";
const CLAY = "#ffc61a";
const TEETH = 7;
const TOOTH_GAP = 9;
const MAX_DENSITY = 2;
const SWEEP_MS = 1100;
const SEEN_KEY = "wall-seen";

type Point = readonly [number, number];

const fitCanvas = (canvas: HTMLCanvasElement) => {
  const density = Math.min(MAX_DENSITY, devicePixelRatio);
  const { width, height } = canvas.getBoundingClientRect();
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  const pen = canvas.getContext("2d");
  pen?.scale(density, density);
  return pen ? { pen, width, height } : null;
};

/** Pulls one row of teeth from a to b, keeping the comb square to the direction it moves. */
function pull(pen: CanvasRenderingContext2D, from: readonly Point[], to: readonly Point[]) {
  pen.beginPath();
  from.forEach(([x, y], i) => {
    const next = to[i];
    if (!next) return;
    pen.moveTo(x, y);
    pen.lineTo(next[0], next[1]);
  });
  pen.stroke();
}

const teethAt = ([x, y]: Point, angle: number): Point[] =>
  Array.from({ length: TEETH }, (_, i) => {
    const offset = (i - (TEETH - 1) / 2) * TOOTH_GAP;
    return [x - Math.sin(angle) * offset, y + Math.cos(angle) * offset] as const;
  });

/** Opening move: fresh clay covers the painting and a comb scrapes it back, row by row. */
function uncover(canvas: HTMLCanvasElement, done: () => void): () => void {
  const wall = fitCanvas(canvas);
  if (!wall) {
    done();
    return () => {};
  }
  const { pen, width, height } = wall;
  pen.fillStyle = CLAY;
  pen.fillRect(0, 0, width, height);
  pen.globalCompositeOperation = "destination-out";
  pen.lineCap = "round";
  pen.lineWidth = TOOTH_GAP * 0.72;
  const rows = Math.ceil(height / (TEETH * TOOTH_GAP)) + 1;
  const start = performance.now();
  let previous = 0;
  let frame = 0;

  const rowTeeth = (row: number, t: number): Point[] => {
    const x = row % 2 ? width * (1 - t) : width * t;
    const middle = row * TEETH * TOOTH_GAP + Math.sin(t * 9 + row) * 10;
    return Array.from({ length: TEETH }, (_, i) => [x, middle + (i - TEETH / 2) * TOOTH_GAP] as const);
  };
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / SWEEP_MS);
    const eased = 1 - (1 - t) ** 2;
    for (let row = 0; row < rows; row++) pull(pen, rowTeeth(row, previous), rowTeeth(row, eased));
    previous = eased;
    if (t < 1) frame = requestAnimationFrame(step);
    else done();
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}

const wasSeen = () => {
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return true;
    sessionStorage.setItem(SEEN_KEY, "1");
    return false;
  } catch {
    return true;
  }
};

interface CombWallProps {
  /** The opening lies over the wall. It uncovers the wall itself, and nothing here moves until then. */
  isWaiting: boolean;
  /** The opening has shown the logo already, so its flowers do not open a second time. */
  hasLogo: boolean;
  children: ReactNode;
}

/** A clay wall you can comb with a finger, the way Khovar painters do. */
export function CombWall({ isWaiting, hasLogo, children }: CombWallProps) {
  const comb = useRef<HTMLCanvasElement>(null);
  const cover = useRef<HTMLCanvasElement>(null);
  const pen = useRef<CanvasRenderingContext2D>(undefined);
  const last = useRef<{ at: Point; teeth: Point[] | null }>(undefined);
  const [isCovered, setIsCovered] = useState(() => !wasSeen() && !isStill() && !isWaiting);
  const [isCombed, setIsCombed] = useState(false);

  useEffect(() => {
    if (isCovered && cover.current) return uncover(cover.current, () => setIsCovered(false));
    return undefined;
  }, [isCovered]);

  const smooth = () => {
    const wall = comb.current && fitCanvas(comb.current);
    pen.current = wall?.pen;
    if (wall) {
      wall.pen.strokeStyle = INK;
      wall.pen.lineWidth = 3;
      wall.pen.lineCap = "round";
    }
    setIsCombed(false);
  };

  const begin = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.target as Element).closest("a, button")) return;
    if (!pen.current) smooth();
    last.current = { at: [event.nativeEvent.offsetX, event.nativeEvent.offsetY], teeth: null };
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const from = last.current;
    if (!from || !pen.current || !comb.current) return;
    const box = comb.current.getBoundingClientRect();
    const at: Point = [event.clientX - box.left, event.clientY - box.top];
    if (!from.teeth && Math.hypot(at[0] - from.at[0], at[1] - from.at[1]) < 6) return;
    const teeth = teethAt(at, Math.atan2(at[1] - from.at[1], at[0] - from.at[0]));
    if (from.teeth) pull(pen.current, from.teeth, teeth);
    last.current = { at, teeth };
    setIsCombed(true);
  };
  const end = () => {
    last.current = undefined;
  };

  return (
    <div
      className={`wall-hero on-palash ${isCovered || isWaiting ? "wall-fresh" : ""} ${hasLogo ? "wall-known" : ""}`}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
    >
      <canvas ref={comb} className="wall-comb" aria-hidden="true" />
      {children}
      {isCovered && <canvas ref={cover} className="wall-cover" aria-hidden="true" />}
      {isCombed && (
        <button type="button" className="btn btn-quiet btn-small wall-again" onClick={smooth}>
          Smooth the wall
        </button>
      )}
    </div>
  );
}
