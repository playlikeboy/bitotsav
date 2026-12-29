/* What the palash scene is made of: its colours, its timing, and every leaf and flower on the tree. */
import { STAGES } from "../art/bloom.ts";
import { seeded } from "../art/creatures.ts";
import { mix, ramp } from "../art/ramp.ts";
import { sheet } from "../art/sheet.ts";
import { growTree, type Tree, type Twig } from "./tree.ts";

export type Sprites = readonly HTMLCanvasElement[];

export interface Palette {
  sky: string;
  strokes: string;
  /** The sun by day and the moon by night. It is behind the crown until the leaves are down. */
  disc: string;
  discOnFire: string;
  fire: string;
  fireStrokes: string;
  hills: readonly [string, string];
  hillsOnFire: readonly [string, string];
  wood: string;
  furrow: string;
  leaves: readonly string[];
  /** Back, middle and front petal. */
  flowers: readonly (readonly [string, string, string])[];
}

export const DAY: Palette = {
  sky: "#eef4f6",
  strokes: "#d5e2e8",
  disc: "#ffdf80",
  discOnFire: "#ff8a1f",
  fire: "#ffc61a",
  fireStrokes: "#ffdc6b",
  hills: ["#b4cdc6", "#7fae97"],
  hillsOnFire: ["#ff9a1f", "#f4631a"],
  wood: "#2a0d1c",
  furrow: "#54303f",
  leaves: ["#1e6b45", "#2f8557", "#165138"],
  flowers: [
    ["#ff5a1f", "#e8400c", "#c22a12"],
    ["#ff7a1f", "#ff5a1f", "#d8340c"],
    ["#f04e12", "#d8340c", "#a82410"],
  ],
};
export const NIGHT: Palette = {
  sky: "#43223a",
  strokes: "#57304b",
  disc: "#ffe9cc",
  discOnFire: "#c2441a",
  fire: "#8a2212",
  fireStrokes: "#b23a18",
  hills: ["#542c48", "#351a2d"],
  hillsOnFire: ["#c2441a", "#5e160f"],
  wood: "#10040b",
  furrow: "#43223a",
  leaves: ["#2b6a4b", "#3a8460", "#1d4f38"],
  flowers: [
    ["#ffc61a", "#ff8a1f", "#ff5a1f"],
    ["#ffe39a", "#ffc61a", "#ff8a1f"],
    ["#ff8a1f", "#ff5a1f", "#e8400c"],
  ],
};

/** Where each part of the film starts and ends. */
export const FALL = [0.1, 0.38] as const;
export const FALLING = 0.09;
export const SWEPT = [0.5, 0.62] as const;
export const BLOOM = [0.5, 0.78] as const;
export const OPENING = 0.07;
export const CATCH = [0.72, 0.92] as const;

/** 0 on the twig, 1 on the ground. `turn` is when this leaf lets go, from 0 for the first to 1 for the last. */
export const leafFall = (progress: number, turn: number): number => {
  const start = mix(FALL[0], FALL[1], turn);
  return Math.min(1, Math.max(0, (progress - start) / FALLING));
};
/** 0 is no flower, 1 an open one. A flower opens a little too far and settles. */
export const flowerOpen = (progress: number, turn: number): number => {
  const start = mix(BLOOM[0], BLOOM[1], turn);
  const share = ramp(start, start + OPENING, progress);
  return share + Math.sin(share * Math.PI) * 0.16;
};

export interface Hanging extends Twig {
  turn: number;
  size: number;
  tone: number;
  sway: number;
}

/** The first flower opens at the end of a low branch, and the fire spreads from there. */
const SPARK = { x: -330, y: -470 } as const;
const FURTHEST = 980;

/**
 * Leaves and flowers go in groups, by when their turn comes. A group that is not moving is one
 * picture, so a frame only draws the few hundred pieces that are on their way.
 */
export const GROUPS = 5;
const inGroups = (pieces: readonly Hanging[]): Hanging[][] =>
  Array.from({ length: GROUPS }, (_, group) => pieces.filter(({ turn }) => Math.min(GROUPS - 1, Math.floor(turn * GROUPS)) === group));

function hang(tree: Tree): { leaves: Hanging[][]; flowers: Hanging[][] } {
  const random = seeded("on the twigs");
  const place = (twig: Twig, reach: number) => ({
    x: twig.x + (random() - 0.5) * reach,
    y: twig.y + (random() - 0.5) * reach,
    angle: twig.angle + (random() - 0.5) * 1.6,
    tone: Math.floor(random() * 3),
    sway: random() * 6,
  });
  const leaves = tree.twigs.map((twig) => ({ ...place(twig, 64), turn: random(), size: 78 + random() * 40 }));
  const flowers = tree.twigs
    .filter((_, index) => index % 5 !== 0 && index % 2 === 0)
    .map((twig) => {
      const spot = place(twig, 40);
      const distance = Math.hypot(spot.x - SPARK.x, spot.y - SPARK.y) / FURTHEST;
      return { ...spot, turn: Math.min(1, distance * 0.88 + random() * 0.12), size: 74 + random() * 46 };
    });
  return { leaves: inGroups(leaves), flowers: inGroups(flowers) };
}

const LEAFLET = "M0 0C-11-9-15-25-4-40Q0-45 4-40C15-25 11-9 0 0Z";

/** Palash leaves come in threes. Veins are cut out, so they need a canvas of their own. */
export function leafSprite(colour: string, density: number): HTMLCanvasElement {
  return sheet({ width: 100, height: 100 }, density, (pen) => {
    const leaflet = new Path2D(LEAFLET);
    pen.translate(50, 52);
    for (const angle of [0, -1.75, 1.75]) {
      pen.save();
      pen.rotate(angle);
      pen.fillStyle = colour;
      pen.fill(leaflet);
      pen.globalCompositeOperation = "destination-out";
      pen.lineWidth = 1.7;
      pen.beginPath();
      for (const y of [-10, -18, -26, -34]) {
        pen.moveTo(-7, y - 4);
        pen.lineTo(0, y);
        pen.lineTo(7, y - 4);
      }
      pen.stroke();
      pen.restore();
    }
    pen.strokeStyle = colour;
    pen.lineWidth = 3;
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.lineTo(0, 40);
    pen.stroke();
  });
}

export function flowerSprite(tones: Palette["flowers"][number], cup: string, density: number): HTMLCanvasElement {
  return sheet({ width: 116, height: 111 }, density, (pen) => {
    pen.translate(9, 10);
    STAGES.bloom.petals.forEach(({ combed }, index) => {
      pen.fillStyle = tones[index] ?? tones[0];
      pen.fill(new Path2D(combed));
    });
    pen.fillStyle = cup;
    pen.fill(new Path2D(STAGES.bloom.cup));
  });
}

let grown: ({ tree: Tree } & ReturnType<typeof hang>) | undefined;
/** The tree with everything that hangs on it. It is grown once, when it is first needed. */
export const growOnce = () => {
  if (!grown) {
    const tree = growTree("palash");
    grown = { tree, ...hang(tree) };
  }
  return grown;
};

export function drawLeaf(pen: CanvasRenderingContext2D, sprites: Sprites, { x, y, angle, turn, size, tone, sway }: Hanging, progress: number) {
  const fall = leafFall(progress, turn);
  const sprite = sprites[tone];
  if (fall === 1 || !sprite) return;
  // A leaf swings to and fro on its way down, and is part of the carpet when it lands.
  const swing = Math.sin(fall * 9 + sway) * Math.sin(fall * Math.PI);
  pen.save();
  if (fall > 0.9) pen.globalAlpha = (1 - fall) * 10;
  pen.translate(x + swing * 70 + fall * 60, mix(y, 4, fall * fall * 0.4 + fall * 0.6));
  pen.rotate(angle + Math.PI / 2 + swing * 1.2 + fall * 2);
  pen.scale(size / 100, size / 100);
  pen.drawImage(sprite, -50, -92, 100, 100);
  pen.restore();
}

export function drawFlower(pen: CanvasRenderingContext2D, sprites: Sprites, { x, y, angle, turn, size, tone }: Hanging, progress: number) {
  const open = flowerOpen(progress, turn);
  const sprite = sprites[tone];
  if (!open || !sprite) return;
  pen.save();
  pen.translate(x, y);
  pen.rotate((angle + Math.PI / 2) * 0.7);
  pen.scale((size / 100) * open, (size / 100) * open);
  pen.drawImage(sprite, -46, -78, 116, 111);
  pen.restore();
}
