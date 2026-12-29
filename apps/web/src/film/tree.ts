/*
 * One palash tree. It is grown from a seed, so it is the same tree on every phone, and it keeps
 * a list of the places where leaves hang and flowers open.
 *
 * Units: the tree stands at 0,0 and is about 1000 high. Up is negative, as on a canvas.
 */
import { seeded } from "../art/creatures.ts";

interface Knot {
  x: number;
  y: number;
  /** Half the thickness of the wood here. */
  half: number;
}
export type Branch = readonly Knot[];

/** A place on a twig. */
export interface Twig {
  x: number;
  y: number;
  /** Which way the twig points, in radians. */
  angle: number;
}

export interface Tree {
  branches: readonly Branch[];
  twigs: readonly Twig[];
}

const KNOTS = 7;
const DEEPEST = 6;
/** From here on the wood is thin enough to carry leaves. */
const LEAFY = 3;
const UP = -Math.PI / 2;

interface Shoot {
  x: number;
  y: number;
  angle: number;
  length: number;
  half: number;
  depth: number;
}

export function growTree(seed: string): Tree {
  const random = seeded(seed);
  const branches: Branch[] = [];
  const twigs: Twig[] = [];
  const jitter = (size: number) => (random() - 0.5) * 2 * size;

  const grow = (shoot: Shoot): void => {
    const { length, half, depth } = shoot;
    const thinnest = half * (depth === DEEPEST ? 0.35 : 0.68);
    const knots: Knot[] = [];
    let { x, y, angle } = shoot;
    // Palash wood is crooked: it leans one way and then thinks better of it.
    const lean = jitter(0.34);
    for (let index = 0; index <= KNOTS; index++) {
      const share = index / KNOTS;
      knots.push({ x, y, half: half + (thinnest - half) * share });
      if (depth >= LEAFY && index > 1 && index % 2 === 0) twigs.push({ x, y, angle });
      angle += (index < KNOTS / 2 ? lean : -lean) / 2 + jitter(0.07);
      // Every branch reaches for the light a little.
      angle += Math.sin(UP - angle) * 0.05;
      x += (Math.cos(angle) * length) / KNOTS;
      y += (Math.sin(angle) * length) / KNOTS;
    }
    branches.push(knots);
    if (depth === DEEPEST) return;
    const end = knots.at(-1) ?? { x, y, half: thinnest };
    const spread = 0.36 + random() * 0.24;
    const next = { x: end.x, y: end.y, half: thinnest, depth: depth + 1 };
    grow({ ...next, angle: angle - spread, length: length * (0.7 + random() * 0.14) });
    grow({ ...next, angle: angle + spread * 1.1, length: length * (0.7 + random() * 0.14), half: thinnest * 0.88 });
    if (depth === 1 || depth === 2) {
      const fork = knots[4] ?? end;
      const side = depth === 1 ? -1 : 1;
      grow({ x: fork.x, y: fork.y, angle: angle + side * (0.85 + random() * 0.25), length: length * 0.72, half: fork.half * 0.6, depth: depth + 2 });
    }
  };
  grow({ x: 0, y: 14, angle: UP - 0.06, length: 262, half: 30, depth: 0 });
  return { branches, twigs };
}

/** The wood as one shape for each branch, wide at the bottom and thin at the end. */
export function drawWood(pen: CanvasRenderingContext2D, branches: readonly Branch[]): void {
  for (const knots of branches) {
    const sides = knots.map((knot, index) => {
      const before = knots[index - 1] ?? knot;
      const after = knots[index + 1] ?? knot;
      const along = Math.atan2(after.y - before.y, after.x - before.x);
      return { ...knot, across: along + Math.PI / 2 };
    });
    pen.beginPath();
    for (const { x, y, half, across } of sides) pen.lineTo(x + Math.cos(across) * half, y + Math.sin(across) * half);
    for (const { x, y, half, across } of sides.toReversed()) pen.lineTo(x - Math.cos(across) * half, y - Math.sin(across) * half);
    pen.fill();
    const [first, last] = [knots[0], knots.at(-1)];
    pen.beginPath();
    if (first) pen.arc(first.x, first.y, first.half, 0, Math.PI * 2);
    if (last) pen.arc(last.x, last.y, last.half, 0, Math.PI * 2);
    pen.fill();
  }
  combWood(pen, branches);
}

const THINNEST_COMBED = 9;

/** Three comb lines up the trunk and the thick branches. */
function combWood(pen: CanvasRenderingContext2D, branches: readonly Branch[]) {
  pen.globalCompositeOperation = "destination-out";
  pen.lineWidth = 3.2;
  pen.beginPath();
  for (const knots of branches) {
    if ((knots[0]?.half ?? 0) < THINNEST_COMBED) continue;
    for (const lane of [-0.5, 0, 0.5]) {
      knots.slice(0, -1).forEach(({ x, y, half }, index) => {
        const sway = lane * half * 1.15 + Math.sin(index * 1.7) * half * 0.12;
        if (index) pen.lineTo(x + sway, y);
        else pen.moveTo(x + sway, y - 6);
      });
    }
  }
  pen.stroke();
  pen.globalCompositeOperation = "source-over";
}
