/*
 * What comes down in a Jharkhand spring: palash petals, the last sal leaves, and the white
 * fluff of the silk-cotton tree, which drifts past like snow. Where a piece is depends only on
 * the time, so nothing has to be remembered between frames.
 */
import { FALLEN } from "../art/bloom.ts";
import { seeded } from "../art/creatures.ts";
import { sheet } from "../art/sheet.ts";
import type { Frame } from "../art/useFilm.ts";

const KINDS = ["petal", "leaf", "cotton"] as const;
type Kind = (typeof KINDS)[number];

export interface Piece {
  kind: Kind;
  /** Where it starts, as shares of the frame. */
  x: number;
  y: number;
  /** Frames fallen in a second. */
  speed: number;
  /** 0.6 is far away, 1.4 close to the camera. */
  near: number;
  /** Where in its sway and its tumble it is. */
  phase: number;
  tone: number;
}

export interface DriftColours {
  petals: readonly string[];
  leaves: readonly string[];
  cotton: string;
}

const TURN = Math.PI * 2;
const SPEEDS: Record<Kind, number> = { petal: 0.085, leaf: 0.11, cotton: 0.04 };
/** Room above and below the frame, so that a piece never appears out of nowhere. */
const MARGIN = 0.12;

/** The same seed always gives the same shower. `mix` says how many of each kind, in turn. */
export function shower(seed: string, count: number, mix: readonly Kind[] = KINDS): Piece[] {
  const random = seeded(seed);
  return Array.from({ length: count }, (_, index) => {
    const kind = mix[index % mix.length] ?? "petal";
    const near = 0.6 + random() * 0.8;
    return { kind, x: random(), y: random(), speed: SPEEDS[kind] * near * (0.8 + random() * 0.4), near, phase: random() * TURN, tone: random() };
  });
}

const wrap = (value: number, size: number) => ((value % size) + size) % size;

/** Shares of the frame, from a little above it to a little below. */
export function pieceAt(piece: Piece, seconds: number, wind: number): { x: number; y: number } {
  const span = 1 + MARGIN * 2;
  const sway = Math.sin(seconds * 0.9 + piece.phase) * (piece.kind === "cotton" ? 0.05 : 0.03);
  return {
    x: wrap(piece.x + seconds * wind * piece.near, span) - MARGIN + sway,
    y: wrap(piece.y + seconds * piece.speed, span) - MARGIN,
  };
}

const PETAL_LENGTH = 100;
const LEAF = "M-26 0C-14-13 12-13 28 0C12 13-14 13-26 0ZM-24 0H24M-12 0L-4-8M-2 0L6-8M8 0L15-6M-12 0L-4 8M-2 0L6 8M8 0L15 6";
/** Threads of a tuft, as directions and lengths. */
const THREADS = Array.from({ length: 9 }, (_, index) => [Math.cos((index / 9) * TURN), Math.sin((index / 9) * TURN), 5 + ((index * 7) % 5)] as const);

let shapes: { petal: Path2D; leafBody: Path2D; leafVeins: Path2D } | undefined;
/** Made on first use, because a test has no canvas. */
const shapesOnce = () => {
  const split = LEAF.indexOf("M", 1);
  shapes ??= { petal: new Path2D(FALLEN.combed), leafBody: new Path2D(LEAF.slice(0, split)), leafVeins: new Path2D(LEAF.slice(split)) };
  return shapes;
};

/** One petal about its own middle. `flat` is how much of its face is towards us, from -1 to 1. */
export function drawPetal(pen: CanvasRenderingContext2D, length: number, flat: number): void {
  const scale = length / PETAL_LENGTH;
  pen.scale(scale, scale * flat);
  pen.translate(-PETAL_LENGTH / 2, -24);
  pen.fill(shapesOnce().petal);
}

function drawLeaf(pen: CanvasRenderingContext2D, length: number, flat: number) {
  const scale = length / 54;
  const { leafBody, leafVeins } = shapesOnce();
  pen.scale(scale, scale * flat);
  pen.fill(leafBody);
  pen.globalCompositeOperation = "destination-out";
  pen.lineWidth = 1.4;
  pen.stroke(leafVeins);
  pen.globalCompositeOperation = "source-over";
}

function drawCotton(pen: CanvasRenderingContext2D, size: number) {
  const scale = size / 10;
  pen.lineWidth = 1.1;
  pen.beginPath();
  for (const [x, y, reach] of THREADS) {
    pen.moveTo(x * 1.5 * scale, y * 1.5 * scale);
    pen.lineTo(x * reach * scale, y * reach * scale);
  }
  pen.stroke();
  pen.beginPath();
  pen.arc(0, 0, 1.6 * scale, 0, TURN);
  pen.fill();
}

/** Length in pixels on a phone, for a piece that is neither far nor near. */
const SIZES: Record<Kind, number> = { petal: 30, leaf: 30, cotton: 11 };
/** Every kind is drawn once in each colour, this large, and then only copied. */
const SPRITE = { size: 60, density: 1.5 } as const;
const sprites = new Map<string, HTMLCanvasElement>();

/** A piece in one colour, facing us, in the middle of a square. */
function spriteOf(kind: Kind, tone: string): HTMLCanvasElement {
  const key = kind + tone;
  const known = sprites.get(key);
  if (known) return known;
  const made = sheet({ width: SPRITE.size, height: SPRITE.size }, SPRITE.density, (pen) => {
    pen.translate(SPRITE.size / 2, SPRITE.size / 2);
    pen.fillStyle = tone;
    pen.strokeStyle = tone;
    const length = SPRITE.size * 0.8;
    if (kind === "petal") drawPetal(pen, length, 1);
    else if (kind === "leaf") drawLeaf(pen, length, 1);
    else drawCotton(pen, length / 2);
  });
  sprites.set(key, made);
  return made;
}

const pickTone = (tones: readonly string[], tone: number) => tones[Math.floor(tone * tones.length)] ?? tones[0] ?? "#fff";

export function drawShower(pen: CanvasRenderingContext2D, pieces: readonly Piece[], { width, height, seconds }: Frame, colours: DriftColours, wind = 0.03): void {
  const grown = Math.min(1.5, 0.85 + width / 2400);
  for (const piece of pieces) {
    const { x, y } = pieceAt(piece, seconds, wind);
    const tone = piece.kind === "cotton" ? colours.cotton : pickTone(piece.kind === "petal" ? colours.petals : colours.leaves, piece.tone);
    const size = (SIZES[piece.kind] * piece.near * grown) / (piece.kind === "cotton" ? 0.4 : 0.8);
    // Turning over: the piece grows thin, then shows its other side.
    const flat = piece.kind === "cotton" ? 1 : Math.cos(seconds * (1.1 + piece.tone) + piece.phase);
    pen.save();
    pen.translate(x * width, y * height);
    pen.rotate(piece.phase + Math.sin(seconds * 0.8 + piece.phase) * 0.9);
    pen.scale(1, flat);
    pen.drawImage(spriteOf(piece.kind, tone), -size / 2, -size / 2, size, size);
    pen.restore();
  }
}
