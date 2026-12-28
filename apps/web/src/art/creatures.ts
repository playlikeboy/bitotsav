/*
 * Khovar wall paintings are made by combing wet pale clay off a dark wall. Each creature
 * here is a dark silhouette with comb lines cut into it, drawn from a seed, so the same
 * pass always gives the same animal. Every stamp collected combs one more band.
 */
export const SPECIES = ["elephant", "peacock", "bull", "fish", "deer", "tortoise"] as const;
export type Species = (typeof SPECIES)[number];

interface Shape {
  /** Filled silhouette. Comb lines are clipped to it. */
  body: string;
  /** Legs, horns, tails: thick strokes in the body colour. */
  limbs: { d: string; width: number }[];
  eye: [number, number];
  /** Horizontal extent that gets combed. */
  span: [number, number];
}

export const CREATURE_WIDTH = 240;
export const CREATURE_HEIGHT = 180;
export const BANDS = 9;

const SHAPES: Record<Species, Shape> = {
  elephant: {
    body: "M26 104C22 62 54 40 98 40c18 0 32 3 44 9 8-15 40-18 52 2 8 14 6 28 4 42-2 20 4 34 14 34 6 0 7 8 1 11-20 9-34-6-36-30-1-8-4-13-9-14-2 12-6 20-12 25v42h-22v-32c-18 5-38 5-56 0v32H56v-37C38 119 28 113 26 104Z",
    limbs: [
      { d: "M28 92C14 98 12 116 16 130", width: 5 },
      { d: "M182 98c8 6 18 6 25 0", width: 5 },
    ],
    eye: [178, 66],
    span: [26, 166],
  },
  peacock: {
    body: "M206 38c9 1 13 9 9 16-4 5-9 6-12 12-5 11-4 26-11 38-9 16-28 24-48 22C108 122 72 142 34 148c-14 2-24-6-22-18C16 96 58 62 108 62c26 0 46 10 60 14 8-4 10-14 14-22 5-10 13-17 24-16Z",
    limbs: [
      { d: "M214 48l14 4", width: 6 },
      { d: "M204 38l-4-16M208 38l3-18M212 40l10-14", width: 3.5 },
      { d: "M150 122l-4 38M168 116l2 44M136 162h16M162 162h16", width: 5 },
    ],
    eye: [206, 48],
    span: [12, 184],
  },
  bull: {
    body: "M30 78c10-14 40-14 66-12 10-20 34-26 46-4 16 0 28-2 38 4 12-2 28 6 32 18 3 10-4 16-12 16-10 0-16 2-22 10-4 6-8 12-16 14l-2 40h-18v-34c-18 4-42 4-62 0v34H62v-38C42 122 24 106 30 78Z",
    limbs: [
      { d: "M184 68c-6-20 0-36 16-44M194 68c4-16 16-24 30-24", width: 6 },
      { d: "M31 84C16 92 14 116 20 136", width: 5 },
    ],
    eye: [194, 82],
    span: [28, 176],
  },
  fish: {
    body: "M222 92c-20 34-60 54-104 50-24-2-44-12-58-28-10 10-26 24-46 30 8-18 10-34 9-52C22 72 18 56 10 40c20 4 38 16 50 28 16-16 38-25 60-26 44-2 82 18 102 50Z",
    limbs: [
      { d: "M118 44c4-14 18-22 34-22M122 142c4 12 14 18 28 18", width: 7 },
      { d: "M222 92l8 0", width: 5 },
    ],
    eye: [194, 82],
    span: [12, 180],
  },
  deer: {
    body: "M206 50c12 2 20 8 20 14 0 7-9 8-20 9-8 1-10 6-13 14-5 14-12 24-24 30l-2 48h-11l-5-44c-20 4-44 4-62-1l-6 45H72l1-50c-12-6-20-16-20-28 0-14 12-22 30-23 28-1 54 4 74 0 12-3 16-16 24-24 6-6 15-8 25-6Z",
    limbs: [
      { d: "M194 48c-10-10-12-24-8-38M190 32l-14-6M202 48c0-12 6-22 16-28M206 32l-4-12", width: 4.5 },
      { d: "M54 82l-14-8", width: 7 },
    ],
    eye: [207, 60],
    span: [52, 184],
  },
  tortoise: {
    body: "M34 122c-4-46 34-78 82-78 46 0 80 30 82 72 0 4-2 8-8 10H46c-6 0-11 0-12-4Z",
    limbs: [
      { d: "M190 112c12-2 14-12 24-14", width: 20 },
      { d: "M62 128l-6 20M172 128l8 20M98 130l-2 16M138 130l3 16", width: 15 },
      { d: "M36 124l-20 6", width: 7 },
    ],
    eye: [215, 95],
    span: [32, 200],
  },
};

type Random = () => number;

/** Small seeded generator (mulberry32) so drawings are repeatable. */
export function seeded(seed: string): Random {
  let state = [...seed].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16_777_619), 2_166_136_261);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Comb = (x0: number, x1: number) => string;
const TOP = 18;
const BOTTOM = 172;
const every = (from: number, to: number, step: number) => Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step);
const round = (value: number) => Math.round(value * 10) / 10;

const COMBS: Comb[] = [
  // Three teeth pulled down in a slow wobble.
  (x0, x1) =>
    every(x0 + 3.5, x1 - 1, 5)
      .map(
        (x) =>
          `M${round(x)} ${TOP}${every(TOP, BOTTOM, 24)
            .map(() => "q3 6 0 12t0 12")
            .join("")}`,
      )
      .join(""),
  // Stacked chevrons.
  (x0, x1) =>
    every(TOP, BOTTOM, 8)
      .map((y) => `M${round(x0 + 2)} ${y}L${round((x0 + x1) / 2)} ${y + 8}L${round(x1 - 2)} ${y}`)
      .join(""),
  // Fish scales.
  (x0, x1) =>
    every(TOP, BOTTOM, 8)
      .map((y) => `M${round(x0 + 2)} ${y}q${round((x1 - x0) / 2 - 2)} 12 ${round(x1 - x0 - 4)} 0`)
      .join(""),
  // Ladder.
  (x0, x1) =>
    every(TOP, BOTTOM, 6)
      .map((y) => `M${round(x0 + 3)} ${y}H${round(x1 - 3)}`)
      .join(""),
  // Seeds: round caps turn these into dots.
  (x0, x1) =>
    every(TOP, BOTTOM, 9)
      .map((y) => `M${round((x0 + x1) / 2 - 3.5)} ${y}h.1M${round((x0 + x1) / 2 + 3.5)} ${y + 4.5}h.1`)
      .join(""),
  // Slanted rain.
  (x0, x1) =>
    every(TOP - 12, BOTTOM, 7)
      .map((y) => `M${round(x0 + 2)} ${y + 10}L${round(x1 - 2)} ${y}`)
      .join(""),
];

export interface CreatureArt extends Shape {
  species: Species;
  facesLeft: boolean;
  /** Path data for every combed band. */
  lines: string;
}

const pick = <T>(random: Random, items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;

const shuffled = (random: Random, count: number) =>
  Array.from({ length: count }, (_, index) => ({ index, order: random() }))
    .toSorted((a, b) => a.order - b.order)
    .map(({ index }) => index);

/** `stamps` is 0 to 8. One band is always combed so no creature is ever blank. */
export function drawCreature(seed: string, stamps = BANDS - 1, wanted?: Species): CreatureArt {
  const random = seeded(seed);
  const species = wanted ?? pick(random, SPECIES);
  const shape = SHAPES[species];
  const facesLeft = random() < 0.5;
  const [from, to] = shape.span;
  const width = (to - from) / BANDS;
  const combs = Array.from({ length: BANDS }, () => pick(random, COMBS));
  const lines = shuffled(random, BANDS)
    .slice(0, Math.min(BANDS, stamps + 1))
    .map((band) => {
      const x0 = from + band * width;
      const x1 = x0 + width;
      return `${combs[band]?.(x0, x1)}M${round(x0)} ${TOP}V${BOTTOM}M${round(x1)} ${TOP}V${BOTTOM}`;
    })
    .join("");
  return { ...shape, species, facesLeft, lines };
}
