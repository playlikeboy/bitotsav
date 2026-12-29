/*
 * The main stage after dark. The backdrop is the palash in full blaze, the lights are cones of
 * comb lines, and the audience is the herd. By day and by night this scene is dark.
 */
import { STAGES } from "../art/bloom.ts";
import { CREATURE_WIDTH } from "../art/creatures.ts";
import { beatsAfter, paint } from "../art/gait.ts";
import { theHerd } from "../art/herd.ts";
import { type Size, type Steps, sheet } from "../art/sheet.ts";
import { combStrokes, drawDisc, drawGlow, drawGround, drawRidge, type Glow, type Spot } from "./scenery.ts";

const SKY = "#2a0d1c";
const INK = "#0b0308";
/** The audience stands in the light of the stage. */
const LIT = "#ff8a1f";
const GLOW: Glow = {
  paint: [
    [0, "#c2451d"],
    [0.35, "#8a2415"],
    [0.75, "#4a1420"],
    [1, SKY],
  ],
  comb: [
    [0, "#ffb04a"],
    [0.35, "#d2551f"],
    [0.75, "#6b2430"],
    [1, "#45202f"],
  ],
};
const BLAZE_TONES = ["#ffc61a", "#ffe39a", "#ffe39a", "#ff8a1f", "#ff8a1f"];

/** Where each light hangs along the roof, which way it leans, and its colour. */
const LIGHTS = [
  { at: 0.06, lean: -0.75, turn: 0.4, colour: "#ffc61a" },
  { at: 0.3, lean: -0.3, turn: -0.5, colour: "#ff8a1f" },
  { at: 0.7, lean: 0.3, turn: 0.5, colour: "#ff8a1f" },
  { at: 0.94, lean: 0.75, turn: -0.4, colour: "#ffc61a" },
] as const;

interface Show {
  size: Size;
  /** Left end of the stage floor, and pixels in one unit. The stage is 100 wide. */
  corner: Spot;
  unit: number;
  /** Where the audience stands, closer to us than the stage. */
  front: number;
  backdrop: HTMLCanvasElement;
  stage: HTMLCanvasElement;
  animalScale: number;
}

const ROOF = 74;
const FLOOR = 10;

/** Two towers, a roof like a stretched cloth, and a floor. Comb lines let the glow through. */
function drawStage(pen: CanvasRenderingContext2D) {
  pen.fillStyle = INK;
  pen.fillRect(-6, -FLOOR, 112, FLOOR + 4);
  pen.fillRect(-4, -ROOF, 7, ROOF);
  pen.fillRect(97, -ROOF, 7, ROOF);
  pen.beginPath();
  pen.moveTo(-12, -ROOF + 3);
  pen.quadraticCurveTo(50, -ROOF - 34, 112, -ROOF + 3);
  pen.quadraticCurveTo(50, -ROOF - 14, -12, -ROOF + 3);
  pen.fill();
  // Loudspeakers, in stacks on both sides.
  for (const x of [-20, 108]) pen.fillRect(x, -30, 12, 32);
  pen.globalCompositeOperation = "destination-out";
  pen.lineWidth = 0.9;
  pen.beginPath();
  for (const x of [-4, 97]) {
    for (let y = -ROOF + 6; y < -FLOOR - 4; y += 7) {
      pen.moveTo(x + 1.6, y);
      pen.lineTo(x + 5.4, y + 3.5);
      pen.lineTo(x + 1.6, y + 7);
    }
  }
  for (let x = 0; x < 100; x += 6) {
    pen.moveTo(x, -FLOOR + 3);
    pen.lineTo(x + 3, -FLOOR + 7);
  }
  pen.stroke();
  for (const x of [-14, 114]) {
    for (const y of [-22, -8]) {
      pen.beginPath();
      pen.arc(x, y, 4, 0, Math.PI * 2);
      pen.moveTo(x + 1.8, y);
      pen.arc(x, y, 1.8, 0, Math.PI * 2);
      pen.stroke();
    }
  }
  pen.globalCompositeOperation = "source-over";
}

/** The flower that hangs at the back of the stage. */
function drawEmblem(pen: CanvasRenderingContext2D) {
  STAGES.blaze.petals.forEach(({ combed }, index) => {
    pen.fillStyle = BLAZE_TONES[index] ?? "#ffc61a";
    pen.fill(new Path2D(combed));
  });
  pen.fillStyle = INK;
  pen.fill(new Path2D(STAGES.blaze.cup));
}

export function* setNight(size: Size, _isNight: boolean, density: number): Steps<Show> {
  const { width, height } = size;
  const ground = height * 0.8;
  const unit = Math.min(width * 0.0054, height * 0.0068);
  const corner = { x: width * (width < 700 ? 0.6 : 0.62) - unit * 50, y: ground };
  const animalScale = Math.min(0.85, Math.max(0.44, width / 1700));
  const middle = { x: corner.x + unit * 50, y: ground - unit * 40 };
  const backdrop = sheet(size, density, (pen) => {
    drawGlow(pen, size, combStrokes(size), middle, Math.max(unit * 130, width * 0.42), GLOW);
    drawDisc(pen, { x: width * (width < 700 ? 0.14 : 0.12), y: height * 0.24 }, Math.min(width, height) * 0.1, "#ffe9cc", "#2a0d1c");
    drawRidge(pen, size, { colour: "#4a1522", level: 0.74, trees: height * 0.17, count: Math.ceil(width / 80) }, "stage hills");
    pen.translate(middle.x - unit * 34, middle.y - unit * 29);
    pen.scale(unit * 0.7, unit * 0.7);
    drawEmblem(pen);
  });
  yield;
  const stage = sheet(size, density, (pen) => {
    pen.save();
    pen.translate(corner.x, corner.y);
    pen.scale(unit, unit);
    drawStage(pen);
    pen.restore();
    drawGround(pen, size, { level: ground, scale: animalScale, from: 0, colour: INK, furrow: "#2a0d1c" });
  });
  return { size, front: height * 0.965, unit, corner, backdrop, stage, animalScale };
}

/** A cone of light with the lines of a comb in it. */
function drawLight(pen: CanvasRenderingContext2D, { corner, unit, size }: Show, { at, lean, turn, colour }: (typeof LIGHTS)[number], progress: number) {
  const angle = lean + turn * Math.sin((progress - 0.5) * Math.PI * 1.6);
  const reach = size.height * 1.2;
  pen.save();
  pen.translate(corner.x + at * 100 * unit, corner.y - (ROOF + 6) * unit);
  pen.rotate(angle);
  pen.globalAlpha = 0.2;
  pen.fillStyle = colour;
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.lineTo(-reach * 0.13, -reach);
  pen.lineTo(reach * 0.13, -reach);
  pen.fill();
  pen.globalAlpha = 0.75;
  pen.strokeStyle = colour;
  pen.lineWidth = 1.6;
  pen.beginPath();
  for (const lane of [-0.1, -0.05, 0, 0.05, 0.1]) {
    pen.moveTo(lane * reach * 0.1, -reach * 0.1);
    pen.lineTo(lane * reach, -reach);
  }
  pen.stroke();
  pen.restore();
}

/** The herd walks past in front of the stage while the page is scrolled. Its comb lines show the dark band behind. */
function drawAudience(pen: CanvasRenderingContext2D, { animalScale: scale, size, front }: Show, progress: number) {
  const step = CREATURE_WIDTH * scale * 1.06;
  const walked = progress * size.width * 0.7;
  pen.fillStyle = LIT;
  pen.strokeStyle = LIT;
  theHerd().forEach((animal, index) => {
    const x = size.width * 0.42 - index * step + walked;
    if (x < -step || x > size.width) return;
    pen.save();
    pen.translate(x, front - 163 * scale);
    pen.scale(scale, scale);
    paint(pen, animal, index * 0.37 + beatsAfter(animal.species, walked / scale));
    pen.restore();
  });
}

export function drawNight(pen: CanvasRenderingContext2D, show: Show, progress: number): void {
  const { size, backdrop, stage } = show;
  pen.drawImage(backdrop, 0, 0, size.width, size.height);
  for (const light of LIGHTS) drawLight(pen, show, light, progress);
  pen.drawImage(stage, 0, 0, size.width, size.height);
  drawAudience(pen, show, progress);
}
