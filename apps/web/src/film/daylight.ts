/*
 * One day over the campus, from eight in the morning until two at night. The visitor drags the
 * sun, so everything depends on one number: how far along the day it is.
 */
import { CREATURE_HEIGHT, CREATURE_WIDTH } from "../art/creatures.ts";
import { beatsAfter, paint } from "../art/gait.ts";
import { theHerd } from "../art/herd.ts";
import { mix, ramp } from "../art/ramp.ts";
import { type Size, type Steps, sheet } from "../art/sheet.ts";
import { edgeOf, minuteOf, orbAt } from "../lib/sun.ts";
import { COMB_WIDTH, combStrokes, drawDisc, drawGround, drawRidge, rings, type Spot } from "./scenery.ts";

export const HORIZON = 0.74;
export const ZENITH = 0.2;

type Colour = readonly [red: number, green: number, blue: number];
/** Around the sun, half way out, far away, the comb lines, the far hills, the near hills, the ground, the animals. */
type Light = readonly [Colour, Colour, Colour, Colour, Colour, Colour, Colour, Colour];

const rgb = (hex: number): Colour => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const light = (...colours: readonly [number, number, number, number, number, number, number, number]): Light => colours.map(rgb) as unknown as Light;

/** What the light does through a March day in Ranchi, by the minute. */
const LIGHTS: readonly (readonly [minute: number, light: Light])[] = [
  [480, light(0xffe9a8, 0xf6f3e4, 0xd6e8ee, 0xb9d3dc, 0xb4d2c4, 0x5f9c7d, 0x2a0d1c, 0x2a0d1c)],
  [660, light(0xfff6d8, 0xeaf4f8, 0xbfe0ec, 0xa5cddb, 0xa9d0c0, 0x4f9271, 0x2a0d1c, 0x2a0d1c)],
  [870, light(0xfff0b8, 0xf7f0d6, 0xd9e6d8, 0xc3d3bd, 0xb9cfa4, 0x68955f, 0x2a0d1c, 0x2a0d1c)],
  [990, light(0xffe39a, 0xffd04a, 0xffb52a, 0xffdf86, 0xd9902e, 0x8f6a2c, 0x2a0d1c, 0x2a0d1c)],
  [1060, light(0xffc61a, 0xff7a1f, 0xf04e12, 0xffb04a, 0xc23a18, 0x7e2418, 0x1c0812, 0x1c0812)],
  [1100, light(0xff8a1f, 0xb5301c, 0x5a1626, 0xd2551f, 0x7a1f1f, 0x4a1420, 0x14060e, 0xff8a1f)],
  [1170, light(0x7a2c3a, 0x43162b, 0x2a0d1c, 0x6b2c40, 0x4a1a2c, 0x2e0f1f, 0x0b0308, 0xff8a1f)],
  [1560, light(0x5a2840, 0x34122a, 0x1c0812, 0x55283f, 0x3a1428, 0x240a18, 0x0b0308, 0xff8a1f)],
];

const css = ([red, green, blue]: Colour) => `rgb(${Math.round(red)} ${Math.round(green)} ${Math.round(blue)})`;

function lightAt(minute: number): string[] {
  const after = Math.max(
    1,
    LIGHTS.findIndex(([at]) => at >= minute),
  );
  const [[from, before], [to, next]] = [LIGHTS[after - 1], LIGHTS[after]] as [(typeof LIGHTS)[number], (typeof LIGHTS)[number]];
  const share = Math.min(1, Math.max(0, (minute - from) / (to - from)));
  return before.map((colour, index) => css(colour.map((part, channel) => mix(part, next[index]?.[channel] ?? part, share)) as unknown as Colour));
}

/** The shapes keep still all day and only their colours change, so each is drawn once and then dyed. */
interface DayStage {
  size: Size;
  scale: number;
  density: number;
  comb: HTMLCanvasElement;
  hills: HTMLCanvasElement;
  near: HTMLCanvasElement;
  ground: HTMLCanvasElement;
  /** The animals walk, so theirs is drawn again each time. Their comb lines are cut out of it. */
  herd: HTMLCanvasElement;
}

const ANY = "#000";

function* setDay(size: Size, _isNight: boolean, density: number): Steps<DayStage> {
  const { width, height } = size;
  const scale = Math.min(0.62, Math.max(0.34, width / 2300));
  const trees = Math.ceil(width / 70);
  const comb = sheet(size, density, (pen) => {
    pen.lineWidth = COMB_WIDTH;
    pen.stroke(combStrokes(size));
  });
  yield;
  const hills = sheet(size, density, (pen) => drawRidge(pen, size, { colour: ANY, level: HORIZON - 0.02, trees: height * 0.16, count: trees }, "day far"));
  yield;
  const near = sheet(size, density, (pen) =>
    drawRidge(pen, size, { colour: ANY, level: HORIZON + 0.08, trees: height * 0.2, count: Math.ceil(trees * 0.7) }, "day near"),
  );
  yield;
  const ground = sheet(size, density, (pen) => drawGround(pen, size, { level: height * 0.9, scale, from: 0, colour: ANY }));
  yield;
  theHerd();
  return { size, scale, density, comb, hills, near, ground, herd: sheet({ width, height: CREATURE_HEIGHT * scale }, density, () => undefined) };
}

/** Gives a sheet another colour, and lays it on the picture. */
function drawDyed(pen: CanvasRenderingContext2D, { size, density }: DayStage, shape: HTMLCanvasElement, colour: string | CanvasGradient) {
  const own = shape.getContext("2d");
  if (!own) return;
  own.globalCompositeOperation = "source-in";
  own.fillStyle = colour;
  own.fillRect(0, 0, size.width + 1, size.height + 1);
  pen.drawImage(shape, 0, 0, shape.width / density, shape.height / density);
}

/** The lights of the arena, turning behind the hill once it is dark. */
function drawBeams(pen: CanvasRenderingContext2D, { width, height }: Size, strength: number, progress: number) {
  const reach = height * 1.1;
  for (const [index, lean] of [-0.5, -0.08, 0.36].entries()) {
    pen.save();
    pen.translate(width * 0.24, height * (HORIZON + 0.06));
    pen.rotate(lean + Math.sin(progress * 14 + index * 2) * 0.22);
    pen.globalAlpha = strength * 0.34;
    pen.fillStyle = index === 1 ? "#ffc61a" : "#ff8a1f";
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.lineTo(-reach * 0.1, -reach);
    pen.lineTo(reach * 0.1, -reach);
    pen.fill();
    pen.restore();
  }
}

/** The herd crosses the campus once a day. */
function drawHerd(pen: CanvasRenderingContext2D, { size, scale, herd, density }: DayStage, ground: number, progress: number, colour: string) {
  const own = herd.getContext("2d");
  if (!own) return;
  const step = CREATURE_WIDTH * scale * 1.12;
  const walked = progress * size.width * 0.55;
  own.setTransform(density, 0, 0, density, 0, 0);
  own.clearRect(0, 0, size.width, CREATURE_HEIGHT * scale);
  own.fillStyle = colour;
  own.strokeStyle = colour;
  theHerd().forEach((animal, index) => {
    const x = size.width * 0.5 - index * step + walked;
    if (x < -step || x > size.width) return;
    own.save();
    own.translate(x, 0);
    own.scale(scale, scale);
    paint(own, animal, index * 0.37 + beatsAfter(animal.species, walked / scale));
    own.restore();
  });
  pen.drawImage(herd, 0, ground - 163 * scale, size.width, CREATURE_HEIGHT * scale);
}

function drawDay(pen: CanvasRenderingContext2D, stage: DayStage, progress: number): void {
  const { size } = stage;
  const { width, height } = size;
  const minute = minuteOf(progress);
  const [around = "", between = "", far = "", lines = "", hills = "", near = "", ground = "", animals = ""] = lightAt(minute);
  const { isMoon, height: up } = orbAt(minute);
  const radius = Math.min(width * 0.09, height * 0.13);
  // Down here the disc is wholly behind the hills, so nobody sees the sun turn into the moon.
  const lowest = height * HORIZON + radius * 1.4;
  const edge = edgeOf(width);
  const orb: Spot = { x: edge + progress * (width - edge * 2), y: mix(lowest, height * ZENITH + radius * 0.4, up) };
  const reach = Math.max(width * 0.62, height * 1.1);
  pen.fillStyle = rings(pen, orb, reach, [
    [0, around],
    [0.34, between],
    [1, far],
  ]);
  pen.fillRect(0, 0, width, height);
  const shine = rings(pen, orb, reach, [
    [0, around],
    [0.3, lines],
  ]);
  drawDyed(pen, stage, stage.comb, shine);
  drawDisc(pen, orb, radius, isMoon ? "#ffe9cc" : "#ffc61a", isMoon ? "#7a4a52" : "#ff8a1f");
  const isDark = ramp(1090, 1180, minute);
  if (isDark > 0) drawBeams(pen, size, isDark, progress);
  drawDyed(pen, stage, stage.hills, hills);
  drawDyed(pen, stage, stage.near, near);
  drawDyed(pen, stage, stage.ground, ground);
  drawHerd(pen, stage, height * 0.965, progress, animals);
}

export const DAYLIGHT = { set: setDay, draw: drawDay };
