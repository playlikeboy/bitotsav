/*
 * Sky, sun, forest and ground for the opening and the palash scene. All of it is flat paint
 * with comb lines, the way the animals are, so the two sit on the same wall.
 */
import { seeded } from "../art/creatures.ts";
import { mix } from "../art/ramp.ts";
import type { Size } from "../art/sheet.ts";

export interface Spot {
  x: number;
  y: number;
}

const TURN = Math.PI * 2;
/** Below this, comb lines would only blur. */
const SMALLEST_COMBED = 56;

export const COMB_TEETH = 4;
const TOOTH = 10;
const ROW = COMB_TEETH * TOOTH + 16;
const WAVE = 46;
export const COMB_WIDTH = 2.2;

/** The strokes of a comb pulled across a whole wall: four teeth, a gap, four teeth. */
export function combStrokes({ width, height }: Size): Path2D {
  const waves = Math.ceil(width / WAVE) + 3;
  const rows = Math.ceil(height / ROW) + 1;
  const lines = Array.from({ length: rows * COMB_TEETH }, (_, index) => {
    const row = Math.floor(index / COMB_TEETH);
    const y = row * ROW + (index % COMB_TEETH) * TOOTH;
    // Each row starts at another point of its wave, as a hand would.
    return `M${-WAVE - ((row * 29) % WAVE)} ${y}q${WAVE / 2} ${row % 2 ? -9 : 9} ${WAVE} 0${`t${WAVE} 0`.repeat(waves)}`;
  });
  return new Path2D(lines.join(""));
}

/** Colours from the middle of the light outwards. */
export interface Glow {
  paint: readonly (readonly [number, string])[];
  comb: readonly (readonly [number, string])[];
}

export const DAWN: Glow = {
  paint: [
    [0, "#ffc61a"],
    [0.12, "#ffa41c"],
    [0.32, "#ff7a1f"],
    [0.55, "#ff5a1f"],
    [0.8, "#c23a18"],
    [1, "#2a0d1c"],
  ],
  comb: [
    [0, "rgb(255 233 150 / 0.9)"],
    [0.3, "rgb(255 198 26 / 0.6)"],
    [0.6, "rgb(255 160 60 / 0.42)"],
    [0.9, "rgb(255 120 40 / 0.5)"],
    [1, "rgb(255 90 31 / 0)"],
  ],
};

export function rings(pen: CanvasRenderingContext2D, { x, y }: Spot, radius: number, stops: Glow["paint"]): CanvasGradient {
  const paint = pen.createRadialGradient(x, y, 0, x, y, Math.max(1, radius));
  for (const [share, colour] of stops) paint.addColorStop(share, colour);
  return paint;
}

/** Light spreads from `centre` through the paint and the comb strokes. */
export function drawGlow(pen: CanvasRenderingContext2D, { width, height }: Size, strokes: Path2D, centre: Spot, radius: number, glow: Glow): void {
  pen.fillStyle = rings(pen, centre, radius, glow.paint);
  pen.fillRect(0, 0, width, height);
  pen.strokeStyle = rings(pen, centre, radius * 1.08, glow.comb);
  pen.lineWidth = COMB_WIDTH;
  pen.stroke(strokes);
}

/** The sun or the moon: a flat disc with rings combed into it. */
export function drawDisc(pen: CanvasRenderingContext2D, { x, y }: Spot, radius: number, paint: string, comb: string): void {
  pen.fillStyle = paint;
  pen.beginPath();
  pen.arc(x, y, radius, 0, TURN);
  pen.fill();
  pen.strokeStyle = comb;
  pen.lineWidth = Math.max(1.6, radius * 0.028);
  pen.beginPath();
  for (const share of [0.3, 0.42, 0.54, 0.76, 0.88]) {
    pen.moveTo(x + radius * share, y);
    pen.arc(x, y, radius * share, 0, TURN);
  }
  pen.stroke();
}

/** One sal tree, drawn the way the wall painters do it: the whole crown is a single leaf with its veins combed in. */
function drawSal(pen: CanvasRenderingContext2D, x: number, base: number, height: number, lean: number) {
  const [top, low] = [base - height, base - height * 0.24];
  const half = height * 0.17;
  const middle = x + lean * 0.6;
  pen.beginPath();
  pen.moveTo(x - height * 0.02, base + 8);
  pen.lineTo(middle, low - height * 0.2);
  pen.lineTo(x + height * 0.02, base + 8);
  pen.fill();
  pen.beginPath();
  pen.moveTo(x + lean, top);
  pen.bezierCurveTo(middle + half * 0.9, top + height * 0.16, middle + half * 1.5, low - height * 0.06, middle, low);
  pen.bezierCurveTo(middle - half * 1.5, low - height * 0.06, middle - half * 0.9, top + height * 0.16, x + lean, top);
  pen.fill();
  if (height < SMALLEST_COMBED) return;
  pen.globalCompositeOperation = "destination-out";
  pen.lineWidth = Math.max(1.1, height * 0.0085);
  pen.beginPath();
  for (let share = 0.14; share < 0.93; share += 0.085) {
    const y = mix(top, low, share);
    const reach = half * 0.92 * Math.sin(Math.PI * share ** 1.25);
    const stem = mix(x + lean, middle, share);
    pen.moveTo(stem - reach, y - reach * 0.55);
    pen.lineTo(stem, y);
    pen.lineTo(stem + reach, y - reach * 0.55);
  }
  pen.stroke();
  pen.globalCompositeOperation = "source-over";
}

export interface Ridge {
  colour: string;
  /** Top of the hill as a share of the height. */
  level: number;
  /** Height of its trees in pixels, and how many stand on it. */
  trees: number;
  count: number;
}

/** The part of a ridge that has anything on it, from the top of the tallest tree down, in shares of the height. */
export const ridgeTop = (level: number, trees: number, height: number): number => level - 0.04 - (trees * 1.2) / height;

/** A line of hills with trees on it. Both ends match, so that copies side by side make one long ridge. */
export function drawRidge(pen: CanvasRenderingContext2D, { width, height }: Size, { colour, level, trees, count }: Ridge, seed: string): void {
  const random = seeded(seed);
  const [first, second] = [random() * TURN, random() * TURN];
  const rise = height * 0.03;
  const top = (x: number) => height * level + Math.sin((x / width) * TURN + first) * rise + Math.sin((x / width) * TURN * 3 + second) * rise * 0.35;
  pen.fillStyle = colour;
  pen.strokeStyle = colour;
  for (let index = 0; index < count; index++) {
    const x = ((index + 0.2 + random() * 0.6) / count) * width;
    const tall = trees * (0.65 + random() * 0.5);
    const lean = (random() - 0.5) * tall * 0.1;
    drawSal(pen, x, top(x), tall, lean);
    // A crown that crosses the end of the sheet goes on at its start.
    if (x < tall * 0.3) drawSal(pen, x + width, top(x), tall, lean);
    if (x > width - tall * 0.3) drawSal(pen, x - width, top(x), tall, lean);
  }
  pen.beginPath();
  pen.moveTo(0, height);
  for (let x = 0; x <= width + 8; x += 8) pen.lineTo(x, top(x));
  pen.lineTo(width + 8, height);
  pen.fill();
}

/** Lays copies of a sheet side by side, `offset` pixels along. */
export function drawAlong(pen: CanvasRenderingContext2D, picture: HTMLCanvasElement, tile: Size, offset: number, width: number, top: number): void {
  const start = -(((offset % tile.width) + tile.width) % tile.width);
  for (let x = start; x < width; x += tile.width) pen.drawImage(picture, x, top, tile.width, tile.height);
}

/** The same number for the same blade, without keeping a list of blades. */
const chance = (index: number, salt: number) => {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43_758.5453;
  return value - Math.floor(value);
};

interface GroundView {
  /** Height of the ground line on screen. */
  level: number;
  /** Pixels in one drawing unit, and the unit at the left edge. */
  scale: number;
  from: number;
  colour: string;
  /** Without a colour the furrows are cut out, and show what lies behind. */
  furrow?: string;
}

const BLADE_GAP = 7;
const FURROWS = [9, 16, 23, 38, 45, 52] as const;

/** Ground with grass. It is measured in the animals' own units, so that a planted foot stays with its blade. */
export function drawGround(pen: CanvasRenderingContext2D, { width, height }: Size, { level, scale, from, colour, furrow }: GroundView): void {
  pen.fillStyle = colour;
  pen.fillRect(0, level, width, height - level);
  pen.strokeStyle = colour;
  pen.lineWidth = Math.max(1.2, scale * 1.3);
  pen.beginPath();
  const last = Math.ceil((from + width / scale) / BLADE_GAP);
  for (let index = Math.floor(from / BLADE_GAP) - 1; index <= last; index++) {
    const x = (index * BLADE_GAP + chance(index, 1) * BLADE_GAP - from) * scale;
    const tall = (3 + chance(index, 2) ** 3 * 13) * scale;
    pen.moveTo(x, level + 2);
    pen.quadraticCurveTo(x, level - tall * 0.6, x + (chance(index, 3) - 0.4) * tall * 0.8, level - tall);
  }
  pen.stroke();
  if (furrow) pen.strokeStyle = furrow;
  else pen.globalCompositeOperation = "destination-out";
  pen.lineWidth = Math.max(1.2, scale * 1.1);
  pen.beginPath();
  for (const depth of FURROWS) {
    const y = level + depth * scale;
    if (y > height) continue;
    const wave = 60 * scale;
    const start = -(((from * scale) % (wave * 2)) + wave * 2) % (wave * 2);
    pen.moveTo(start - wave * 2, y);
    for (let x = start - wave * 2, turn = 1; x < width; x += wave, turn = -turn) pen.quadraticCurveTo(x + wave / 2, y + 5 * scale * turn, x + wave, y);
  }
  pen.stroke();
  pen.globalCompositeOperation = "source-over";
}

const WIPE_TEETH = 7;
const WIPE_GAP = 9;

/** Scrapes everything off the canvas, row by row, so that the page underneath shows. */
export function combAway(pen: CanvasRenderingContext2D, { width, height }: Size, done: number): void {
  const reach = 1 - (1 - done) ** 2;
  const block = WIPE_TEETH * WIPE_GAP;
  pen.globalCompositeOperation = "destination-out";
  pen.lineCap = "round";
  // The last thin strips of paint between the teeth go at the very end.
  pen.lineWidth = WIPE_GAP * (0.74 + 0.6 * Math.max(0, done - 0.8) * 5);
  pen.beginPath();
  for (let row = 0; row <= Math.ceil(height / block); row++) {
    for (let tooth = 0; tooth < WIPE_TEETH; tooth++) {
      const y = row * block + (tooth - WIPE_TEETH / 2 + 0.5) * WIPE_GAP;
      for (let step = 0; step <= 24; step++) {
        const share = (step / 24) * reach;
        const x = (row % 2 ? 1 - share : share) * width;
        pen.lineTo(x, y + Math.sin(share * 9 + row) * 10);
        if (!step) pen.moveTo(x, y + Math.sin(row) * 10);
      }
    }
  }
  pen.stroke();
  pen.globalCompositeOperation = "source-over";
}
