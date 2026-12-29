/*
 * How each painted animal moves. The drawings stay as they are in `creatures.ts`. Here every
 * outline and comb line becomes a row of points, and each point is shifted according to the
 * part of the body it lies on. A comb line on a leg therefore bends with that leg.
 *
 * Time is counted in beats: one beat is one full step cycle, or one sweep of the fish's tail.
 */
import type { CreatureArt, Species } from "./creatures.ts";
import { type Line, type Point, trace, trim } from "./trace.ts";

/** Share of a beat that a foot spends on the ground. */
const DUTY = 0.62;
const TURN = Math.PI * 2;
/** How fast the herd walks, in drawing units a second. An animal is 240 units long. */
export const WALK_SPEED = 38;

interface Leg {
  /** Middle of the leg, and how far to either side it reaches. */
  x: number;
  half: number;
  hip: number;
  ground: number;
  /** Where in the beat this foot lands, from 0 to 1. */
  lands: number;
}

/** How far a point is moved from where it was drawn. */
type Shift = (x: number, y: number) => Point;
/** Works out everything that depends on time once, since a frame moves thousands of points. */
type Motion = (beat: number) => Shift;

interface Rig {
  /** Ground covered while one foot is down. The fish has none, so it is just its pace. */
  stride: number;
  /** How high a foot is lifted. */
  lift: number;
  legs: readonly Leg[];
  /** Legs on the far side, filled shapes that the still drawing leaves out. */
  farLegs: readonly { d: string; leg: Leg }[];
  /** Movement of everything that is not a leg. */
  bend: Motion;
  /** Extra movement for a limb, by its place in the drawing. */
  limbs: Partial<Record<number, Motion>>;
  /** The limb that carries the eye, if it is not on the body. */
  eyeLimb?: number;
}

const wave = (beat: number, late = 0) => Math.sin((beat - late) * TURN);
/** 0 before `from`, 1 after `to`, and a soft ramp between. */
const ramp = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** A small turn about a point. For small angles the sine is the angle, and nothing visibly stretches. */
const around = (cx: number, cy: number, angle: number, x: number, y: number): Point => [(cy - y) * angle, (x - cx) * angle];
/** A hanging tail: still where it is tied, and swinging more towards the end. */
const swing =
  (cx: number, cy: number, length: number, angle: number, rate = 1): Motion =>
  (beat) =>
  (x, y) => {
    const along = Math.min(1, Math.hypot(x - cx, y - cy) / length);
    return around(cx, cy, angle * along * wave(beat * rate, along * 0.2), x, y);
  };

/** A foot over one beat: `reach` runs from half a stride ahead to half a stride behind. */
export function footAt(beat: number): { reach: number; lift: number } {
  const t = beat - Math.floor(beat);
  if (t < DUTY) return { reach: 0.5 - t / DUTY, lift: 0 };
  const swung = (t - DUTY) / (1 - DUTY);
  return { reach: ramp(0, 1, swung) - 0.5, lift: Math.sin(swung * Math.PI) };
}

const STILL: Point = [0, 0];
const leg = (x: number, half: number, hip: number, ground: number, lands: number): Leg => ({ x, half, hip, ground, lands });

/** A head that nods about the shoulders. */
const nod =
  (from: number, to: number, cx: number, cy: number, angle: number, late: number): Motion =>
  (beat) => {
    const now = angle * wave(beat * 2, late);
    return (x, y) => (x > from ? around(cx, cy, now * ramp(from, to, x), x, y) : STILL);
  };

/** Birds hold the head still over the ground, then push it forward, twice a beat. */
const HOLD = 0.6;
const peck = (beat: number, stride: number) => {
  const t = (beat * 2) % 1;
  const held = (stride / DUTY / 2) * HOLD;
  return t < HOLD ? held * (0.5 - t / HOLD) : held * (ramp(HOLD, 1, t) - 0.5);
};

const elephantNod = nod(138, 185, 150, 80, 0.035, 0.1);
const bullNod = nod(158, 190, 166, 88, 0.09, 0.15);
const deerNod = nod(162, 192, 170, 92, 0.07, 0.1);
const PEACOCK_STRIDE = 22;

const RIGS: Record<Species, Rig> = {
  elephant: {
    stride: 30,
    lift: 9,
    legs: [leg(67, 13, 124, 161, 0), leg(145, 13, 120, 161, 0.25)],
    farLegs: [
      { d: "M66 112H86V157H66Z", leg: leg(76, 13, 116, 157, 0.5) },
      { d: "M136 108H156V157H136Z", leg: leg(146, 13, 114, 157, 0.75) },
    ],
    bend: (beat) => {
      const head = elephantNod(beat);
      const trunk = wave(beat * 0.5);
      const bob = 1.6 * wave(beat * 2);
      return (x, y) => {
        const [dx, dy] = head(x, y);
        const curl = x > 160 ? trunk * ramp(88, 142, y) : 0;
        return [dx + curl * 15, dy + bob - Math.max(0, curl) * 15 * ramp(178, 212, x)];
      };
    },
    limbs: { 0: swing(28, 92, 40, 0.35) },
  },
  peacock: {
    stride: PEACOCK_STRIDE,
    lift: 9,
    legs: [leg(146, 11, 126, 162, 0), leg(170, 12, 126, 162, 0.5)],
    farLegs: [],
    bend: (beat) => {
      const head = peck(beat, PEACOCK_STRIDE);
      const bob = 1.4 * wave(beat * 2);
      return (x, y) => {
        const train = ramp(120, 12, x);
        return [x > 160 ? head * ramp(92, 56, y) : 0, bob + (train && train * 5 * wave(beat, train * 0.35))];
      };
    },
    limbs: {},
  },
  bull: {
    stride: 30,
    lift: 9,
    legs: [leg(71, 11, 126, 164, 0), leg(152, 12, 122, 164, 0.25)],
    farLegs: [
      { d: "M72 114H88V160H72Z", leg: leg(80, 11, 118, 160, 0.5) },
      { d: "M140 112H156V160H140Z", leg: leg(148, 11, 116, 160, 0.75) },
    ],
    bend: (beat) => {
      const head = bullNod(beat);
      const bob = 1.8 * wave(beat * 2);
      return (x, y) => {
        const [dx, dy] = head(x, y);
        return [dx, dy + bob];
      };
    },
    limbs: { 1: swing(31, 84, 54, 0.3) },
  },
  fish: {
    stride: 26,
    lift: 0,
    legs: [],
    farLegs: [],
    bend: (beat) => {
      const fins = -9 * (1 + wave(beat, 0.2));
      const flick = 6 * wave(beat * 2, 0.5);
      const height = 5 * wave(beat * 0.23) - 7;
      return (x, y) => {
        const towardsTail = (222 - x) / 210;
        const fin = (ramp(46, 22, y) + ramp(140, 160, y)) * ramp(100, 116, x);
        return [fin * fins + ramp(60, 10, x) * flick, towardsTail * towardsTail * 15 * wave(beat, towardsTail * 0.55) + height];
      };
    },
    limbs: {},
  },
  deer: {
    stride: 34,
    lift: 13,
    legs: [leg(80, 12, 118, 165, 0), leg(160, 12, 116, 165, 0.5)],
    farLegs: [
      { d: "M80 106H96L91 161H81Z", leg: leg(87, 12, 112, 161, 0.5) },
      { d: "M148 106H164L162 161H152Z", leg: leg(156, 12, 112, 161, 0) },
    ],
    bend: (beat) => {
      const head = deerNod(beat);
      const bob = 3 * wave(beat * 2, 0.1);
      return (x, y) => {
        const [dx, dy] = head(x, y);
        return [dx, dy + bob];
      };
    },
    limbs: { 1: swing(54, 82, 18, 0.55, 3) },
  },
  tortoise: {
    stride: 13,
    lift: 6,
    legs: [leg(59, 18, 126, 148, 0), leg(97, 16, 126, 146, 0.5), leg(140, 16, 126, 146, 0.25), leg(176, 18, 126, 148, 0.75)],
    farLegs: [],
    bend: (beat) => {
      const rock = 0.02 * wave(beat);
      const bob = 0.8 * wave(beat * 2);
      return (x, y) => {
        const [dx, dy] = around(116, 126, rock, x, y);
        return [dx, dy + bob];
      };
    },
    limbs: {
      // The head comes out for a look round, and goes back in.
      0: (beat) => {
        const look = wave(beat * 0.13);
        return (x) => {
          const out = ramp(182, 204, x) * look;
          return [out * 9, out * -5];
        };
      },
      2: swing(36, 124, 22, 0.35),
    },
    eyeLimb: 0,
  },
};

type Move = (point: Point) => Point;

/** Moves the foot, and lets the body's own movement fade out towards the ground. */
function step({ stride, lift }: Rig, on: Leg, body: Shift, beat: number): Move {
  const foot = footAt(beat - on.lands);
  return ([x, y]) => {
    const [dx, dy] = body(x, y);
    const down = Math.min(1, Math.max(0, (y - on.hip) / (on.ground - on.hip)));
    const knee = Math.sin(down * Math.PI) * foot.lift * 4;
    return [x + dx * (1 - down) + foot.reach * stride * down + knee, y + dy * (1 - down) - foot.lift * lift * down];
  };
}

export interface Pose {
  /** Where a point of the drawing is now. Say which limb it belongs to, if it is not on the body. */
  at: (point: Point, limb?: number) => Point;
  /** The same for each leg on the far side. */
  far: readonly Move[];
}

/** The whole animal at one moment. */
export function pose(species: Species, beat: number): Pose {
  const rig = RIGS[species];
  const body = rig.bend(beat);
  const steps = rig.legs.map((on) => ({ on, move: step(rig, on, body, beat) }));
  const extras = Object.fromEntries(Object.entries(rig.limbs).map(([limb, motion]) => [limb, motion?.(beat)]));
  const highestHip = Math.min(...rig.legs.map((on) => on.hip));
  return {
    far: rig.farLegs.map(({ leg: on }) => step(rig, on, body, beat)),
    at: (point, limb) => {
      const [x, y] = point;
      const stepping = y > highestHip ? steps.find(({ on }) => y > on.hip && Math.abs(x - on.x) <= on.half) : undefined;
      if (stepping) return stepping.move(point);
      const [dx, dy] = body(x, y);
      const [ex, ey] = (limb !== undefined && extras[limb]?.(x, y)) || STILL;
      return [x + dx + ex, y + dy + ey];
    },
  };
}

export interface Animal {
  species: Species;
  farLegs: readonly Line[];
  limbs: readonly { lines: readonly Line[]; width: number }[];
  body: Line;
  combed: readonly Line[];
  eye: Point;
}

/** Turns a drawing into points, once. Everything after this is arithmetic. */
export function prepare(art: CreatureArt): Animal {
  const { species } = art;
  const body = trace(art.body)[0] ?? [];
  return {
    species,
    body,
    farLegs: RIGS[species].farLegs.map(({ d }) => trace(d)[0] ?? []),
    limbs: art.limbs.map(({ d, width }) => ({ lines: trace(d), width })),
    combed: trace(art.lines).flatMap((line) => trim(line, body)),
    eye: art.eye,
  };
}

/** Beats after walking this far, so that a planted foot stays where it is on the ground. */
export const beatsAfter = (species: Species, distance: number): number => (distance * DUTY) / RIGS[species].stride;

const COMB_WIDTH = 1.8;
const EYE = 5;
const PUPIL = 2.2;

function run(pen: CanvasRenderingContext2D, line: Line, move: Move) {
  line.forEach((point, index) => {
    const [x, y] = move(point);
    if (index) pen.lineTo(x, y);
    else pen.moveTo(x, y);
  });
}

function fill(pen: CanvasRenderingContext2D, line: Line, move: Move) {
  pen.beginPath();
  run(pen, line, move);
  pen.fill();
}

const dot = (pen: CanvasRenderingContext2D, [x, y]: Point, radius: number) => {
  pen.beginPath();
  pen.arc(x, y, radius, 0, TURN);
  pen.fill();
};

/** Holds a movement back: 0 is the still drawing, 1 the full step. */
const soften =
  (move: Move, vigour: number): Move =>
  (point) => {
    const [x, y] = move(point);
    return [point[0] + (x - point[0]) * vigour, point[1] + (y - point[1]) * vigour];
  };

/** Paints the animal in the pen's colour. Comb lines are cut out, so the wall shows through. */
export function paint(pen: CanvasRenderingContext2D, animal: Animal, beat: number, vigour = 1): void {
  const { at: posed, far } = pose(animal.species, beat);
  const at = vigour === 1 ? posed : (point: Point, limb?: number) => soften((from) => posed(from, limb), vigour)(point);
  const onBody: Move = (point) => at(point);
  far.forEach((move, index) => {
    fill(pen, animal.farLegs[index] ?? [], soften(move, vigour));
  });
  fill(pen, animal.body, onBody);
  animal.limbs.forEach(({ lines, width }, limb) => {
    pen.beginPath();
    pen.lineWidth = width;
    for (const line of lines) run(pen, line, (point) => at(point, limb));
    pen.stroke();
  });

  const eye = at(animal.eye, RIGS[animal.species].eyeLimb);
  pen.globalCompositeOperation = "destination-out";
  pen.beginPath();
  pen.lineWidth = COMB_WIDTH;
  for (const line of animal.combed) run(pen, line, onBody);
  pen.stroke();
  dot(pen, eye, EYE);
  pen.globalCompositeOperation = "source-over";
  dot(pen, eye, PUPIL);
}
