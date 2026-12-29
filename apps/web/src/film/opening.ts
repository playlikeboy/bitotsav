/*
 * Paints one frame of the opening. The camera looks at the elephant and walks beside it, so
 * the elephant stays put while the forest slides past, faster the closer it is.
 */
import { CREATURE_WIDTH, seeded } from "../art/creatures.ts";
import { type Animal, beatsAfter, paint, WALK_SPEED } from "../art/gait.ts";
import { theHerd } from "../art/herd.ts";
import { mix } from "../art/ramp.ts";
import { type Size, sheet } from "../art/sheet.ts";
import type { Draw, Frame } from "../art/useFilm.ts";
import { type DriftColours, drawPetal, drawShower, shower } from "./drift.ts";
import { combAway, combStrokes, DAWN, drawAlong, drawDisc, drawGlow, drawGround, drawRidge, ridgeTop, type Spot } from "./scenery.ts";
import { type Cue, cueAt, FILM_SECONDS, LANDS_AT, type Moment, momentAt } from "./timeline.ts";

/** Red, green and blue. Light enough for the elephant to stand out against it. `film.css` starts with the same colour. */
const NIGHT = "56 16 38";
const ANIMAL = "#14060e";
const FURROW = "#3a1a2b";
/** Where the animals' feet are in their drawings. */
const FEET = 163;
/** Where the ground is, as a share of the screen. A wide screen tilts up, to make room for the name. */
const GROUND = 0.8;
const GROUND_WIDE = 0.885;
/** On a wide screen the forest stays low, so that it never reaches the name. */
const WIDE_FOREST = 0.66;
const SPACING = 268;
/** The elephant's forehead, in its drawing. The petal lands here and rides along. */
const FOREHEAD = { x: 160, y: 42 } as const;
/** Fewer dots than the page has. Everything moves, so nobody sees it, and a cheap phone keeps up. */
export const SHARPNESS = 1.5;

/** From far to near. `zoom` is how much larger each one is while the camera is close. */
const RIDGES = [
  { colour: "#c4431c", level: 0.73, trees: 0.09, count: 19, depth: 0.1, zoom: 1.12 },
  { colour: "#8c281a", level: 0.76, trees: 0.16, count: 11, depth: 0.24, zoom: 1.4 },
  { colour: "#541720", level: 0.8, trees: 0.25, count: 6, depth: 0.5, zoom: 2 },
] as const;

const SHOWER = shower("opening", 34, ["cotton", "petal", "cotton", "leaf"]);
const SHOWER_COLOURS: DriftColours = { petals: ["#ffc61a", "#ffe9cc", "#ff8a1f"], leaves: ["#14060e", "#3a0f1b"], cotton: "#fff3dc" };

interface Camera {
  /** Pixels in one drawing unit. */
  scale: number;
  /** Height of the ground on the screen. */
  ground: number;
  /** Turns a place in the elephant's drawing into a place on the screen. */
  at: (x: number, y: number) => Spot;
}

const isNarrow = ({ width }: Size) => width < 700;

/** Zooming by equal factors in equal times is what looks steady, so the scale is raised to a power. */
export function cameraAt(pull: number, size: Size): Camera {
  const { width, height } = size;
  const close = (height * 0.84) / 180;
  const wide = width / (CREATURE_WIDTH * (isNarrow(size) ? 2.7 : 7));
  const scale = close * (wide / close) ** pull;
  const looksAt = mix(isNarrow(size) ? 156 : 128, 120, pull);
  const standsAt = mix(0.5, isNarrow(size) ? 0.68 : 0.8, pull) * width;
  const ground = mix(GROUND, isNarrow(size) ? GROUND : GROUND_WIDE, pull) * height;
  return { scale, ground, at: (x, y) => ({ x: standsAt + (x - looksAt) * scale, y: ground + (y - FEET) * scale }) };
}

interface Hills {
  picture: HTMLCanvasElement;
  tile: Size;
  /** Upper edge of the tile, as a share of the screen. */
  top: number;
  depth: number;
  zoom: number;
}

interface Set {
  size: Size;
  /** The morning sky at its brightest. While it is still dark, darkness lies over it. */
  sky: HTMLCanvasElement;
  hills: readonly Hills[];
  /** The animals are cut with comb lines, so they need a canvas of their own. */
  layer: HTMLCanvasElement;
  layerPen: CanvasRenderingContext2D;
}

const sunX = (size: Size) => size.width * (isNarrow(size) ? 0.42 : 0.5);
/** Below the ground line nothing of a ridge can be seen. */
const RIDGE_FOOT = GROUND + 0.02;

function build(size: Size, density: number): Set | undefined {
  const layer = sheet(size, density, () => undefined);
  const layerPen = layer.getContext("2d");
  if (!layerPen) return undefined;
  const width = Math.max(900, size.width);
  return {
    size,
    layer,
    layerPen,
    sky: sheet(size, density, (pen) =>
      drawGlow(pen, size, combStrokes(size), { x: sunX(size), y: cameraAt(1, size).ground }, Math.hypot(size.width, size.height) * 1.75, DAWN),
    ),
    hills: RIDGES.map(({ depth, zoom, colour, level, count, trees: share }, index) => {
      const trees = share * size.height * (isNarrow(size) ? 1 : WIDE_FOREST);
      const top = ridgeTop(level, trees, size.height);
      const tile = { width, height: size.height * (RIDGE_FOOT - top) };
      const picture = sheet(tile, density, (pen) => {
        pen.translate(0, -top * size.height);
        drawRidge(pen, { width, height: size.height }, { colour, level, trees, count }, `ridge-${index}`);
      });
      return { depth, zoom, tile, top, picture };
    }),
  };
}

/** Paints on the spare canvas, then lays it over the scene. Only the part from `top` down is used. */
function onLayer(pen: CanvasRenderingContext2D, { layer, layerPen, size }: Set, top: number, draw: (pen: CanvasRenderingContext2D) => void) {
  const height = size.height - top;
  const density = pen.canvas.width / size.width;
  if (layer.width !== pen.canvas.width) {
    // A new size also clears the canvas and everything that was set on it.
    layer.width = pen.canvas.width;
    layer.height = pen.canvas.height;
    layerPen.scale(density, density);
    layerPen.lineCap = "round";
    layerPen.lineJoin = "round";
  }
  layerPen.clearRect(0, top, size.width, height);
  draw(layerPen);
  pen.drawImage(layer, 0, top * density, layer.width, height * density, 0, top, size.width, height);
}

function drawAnimals(pen: CanvasRenderingContext2D, animals: readonly Animal[], camera: Camera, walked: number, width: number) {
  pen.fillStyle = ANIMAL;
  pen.strokeStyle = ANIMAL;
  animals.forEach((animal, index) => {
    const { x, y } = camera.at(-index * SPACING, 0);
    if (x + CREATURE_WIDTH * camera.scale < 0 || x > width) return;
    pen.save();
    pen.translate(x, y);
    pen.scale(camera.scale, camera.scale);
    paint(pen, animal, index * 0.37 + beatsAfter(animal.species, walked));
    pen.restore();
  });
}

/** The petal swings down like a pendulum, then sits on the elephant's forehead. */
export function petalAt(fall: number, camera: Camera, width: number): Spot & { turn: number } {
  const land = camera.at(FOREHEAD.x, FOREHEAD.y);
  const swing = Math.sin(fall * Math.PI * 2.5) * (1 - fall);
  return { x: land.x + swing * Math.min(width * 0.28, 260), y: mix(-60, land.y, fall), turn: 0.25 + swing * 1.5 };
}

function drawEmber(pen: CanvasRenderingContext2D, { x, y, turn }: ReturnType<typeof petalAt>, length: number, heat: number, seconds: number) {
  if (heat > 0) {
    const reach = length * (1.7 + 0.12 * Math.sin(seconds * 19)) * heat;
    const glow = pen.createRadialGradient(x, y, 0, x, y, reach);
    glow.addColorStop(0, "rgb(255 198 26 / 0.75)");
    glow.addColorStop(0.35, "rgb(255 90 31 / 0.35)");
    glow.addColorStop(1, "rgb(255 90 31 / 0)");
    pen.fillStyle = glow;
    pen.fillRect(x - reach, y - reach, reach * 2, reach * 2);
  }
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  pen.fillStyle = "#ffc61a";
  drawPetal(pen, length, 0.8 + 0.2 * Math.cos(seconds * 4));
  pen.restore();
}

interface Spark {
  born: number;
  x: number;
  rise: number;
  size: number;
  sway: number;
}
const random = seeded("sparks");
const SPARK_LIFE = 2.4;
const SPARKS: readonly Spark[] = Array.from({ length: 44 }, (_, index) => ({
  born: LANDS_AT + (index < 16 ? random() * 0.35 : random() * 4),
  x: (random() - 0.5) * (index < 16 ? 0.35 : 1.5),
  rise: 0.25 + random() * 0.4,
  size: 1.2 + random() * 2.2,
  sway: random() * 6,
}));

function drawSparks(pen: CanvasRenderingContext2D, { width, height, seconds }: Frame, from: Spot) {
  pen.fillStyle = "#ffe39a";
  pen.beginPath();
  for (const { born, x, rise, size, sway } of SPARKS) {
    const age = (seconds - born) / SPARK_LIFE;
    if (age < 0 || age > 1) continue;
    const [left, top] = [from.x + x * width * Math.sqrt(age) + Math.sin(age * 9 + sway) * 8, from.y - rise * height * age];
    pen.moveTo(left, top);
    pen.arc(left, top, size * (1 - age), 0, Math.PI * 2);
  }
  pen.fill();
}

/** Darkness with a hole in it. The hole starts at the petal and grows until the whole sky is morning. */
function drawDarkness(pen: CanvasRenderingContext2D, { width, height }: Size, centre: Spot, light: number) {
  const reach = Math.hypot(width, height) * 1.75 * light ** 1.4 + 1;
  const dark = pen.createRadialGradient(centre.x, centre.y, 0, centre.x, centre.y, reach);
  dark.addColorStop(0, "rgb(181 48 28 / 0)");
  dark.addColorStop(0.3, `rgb(181 48 28 / ${0.3 * (1 - light)})`);
  dark.addColorStop(0.7, `rgb(110 26 24 / ${0.85 * (1 - light)})`);
  dark.addColorStop(1, `rgb(${NIGHT} / ${light < 1 ? 1 : 0})`);
  pen.fillStyle = dark;
  pen.fillRect(0, 0, width, height);
}

function drawSky(pen: CanvasRenderingContext2D, { size, sky, hills }: Set, now: Moment, land: Spot, camera: Camera, walked: number) {
  const { width, height } = size;
  if (now.light > 0) {
    pen.drawImage(sky, 0, 0, width, height);
    if (now.light < 1) drawDarkness(pen, size, { x: mix(land.x, sunX(size), now.light), y: mix(land.y, camera.ground, now.light) }, now.light);
  } else {
    pen.fillStyle = `rgb(${NIGHT})`;
    pen.fillRect(0, 0, width, height);
  }
  const radius = Math.min(width * 0.27, height * 0.19);
  if (now.sun > 0) drawDisc(pen, { x: sunX(size), y: mix(camera.ground + radius, camera.ground - radius * 1.15, now.sun) }, radius, "#ffc61a", "#ff8a1f");
  for (const { picture, tile, depth, zoom, top } of hills) {
    const near = mix(zoom, 1, now.pull);
    const grown = { width: tile.width * near, height: tile.height * near };
    drawAlong(pen, picture, grown, walked * depth * camera.scale, width, camera.ground - (GROUND - top) * height * near);
  }
  if (now.light < 1) {
    // Until the light reaches it, the forest is only a little less dark than the night.
    pen.fillStyle = `rgb(${NIGHT} / ${(1 - now.light) ** 2 * 0.72})`;
    pen.fillRect(0, 0, width, height);
  }
}

export interface Reel {
  onCue: (cue: Cue) => void;
  onEnd: () => void;
}

/** Makes the film. It works out its scenery on the first frame, and again if the screen turns. */
export function openingReel({ onCue, onEnd }: Reel): Draw {
  const animals = theHerd();
  let set: Set | undefined;
  let cue: Cue = "dark";
  return (pen, frame) => {
    const { width, height, seconds } = frame;
    if (seconds >= FILM_SECONDS) {
      onEnd();
      return;
    }
    if (set?.size.width !== width || set.size.height !== height) set = build({ width, height }, Math.min(SHARPNESS, devicePixelRatio));
    if (!set) return;
    const now = momentAt(seconds);
    const camera = cameraAt(now.pull, set.size);
    const walked = seconds * WALK_SPEED;
    const petal = petalAt(now.fall, camera, width);
    drawSky(pen, set, now, petal, camera, walked);
    onLayer(pen, set, Math.max(0, camera.at(0, -12).y), (layer) => drawAnimals(layer, animals, camera, walked, width));
    drawGround(pen, set.size, { level: camera.ground, scale: camera.scale, from: walked - camera.at(0, 0).x / camera.scale, colour: ANIMAL, furrow: FURROW });
    drawSparks(pen, frame, camera.at(FOREHEAD.x, FOREHEAD.y));
    drawEmber(pen, petal, Math.max(16, camera.scale * 17), 1 - now.light, seconds);
    if (now.light > 0) {
      pen.globalAlpha = now.light;
      drawShower(pen, SHOWER, frame, SHOWER_COLOURS, 0.06);
      pen.globalAlpha = 1;
    }
    if (now.wipe > 0) combAway(pen, set.size, now.wipe);
    const next = cueAt(seconds);
    if (next !== cue) onCue(next);
    cue = next;
  };
}
