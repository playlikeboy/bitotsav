/*
 * The year of a palash tree, as a film that the visitor winds by scrolling. Everything depends
 * on one number, how far they have scrolled, so the film runs backwards just as well.
 *
 *   0.00  In full leaf, like any other tree.
 *   0.12  The leaves come down, all of them.
 *   0.46  Bare wood.
 *   0.52  One flower opens, then its neighbours, then every branch.
 *   0.74  The sky catches the colour, and so does the forest behind.
 */
import { CREATURE_HEIGHT, CREATURE_WIDTH } from "../art/creatures.ts";
import { type Animal, beatsAfter, paint } from "../art/gait.ts";
import { theHerd } from "../art/herd.ts";
import { mix, ramp } from "../art/ramp.ts";
import { type Size, type Steps, sheet } from "../art/sheet.ts";
import { drawPetal } from "./drift.ts";
import {
  BLOOM,
  CATCH,
  DAY,
  drawFlower,
  drawLeaf,
  FALL,
  FALLING,
  flowerOpen,
  flowerSprite,
  GROUPS,
  growOnce,
  type Hanging,
  leafFall,
  leafSprite,
  NIGHT,
  OPENING,
  type Palette,
  type Sprites,
  SWEPT,
} from "./palashParts.ts";
import { combStrokes, drawDisc, drawGround, drawRidge, type Spot } from "./scenery.ts";
import { drawWood } from "./tree.ts";

export interface Stage {
  size: Size;
  /** Where the tree stands, and pixels in one of its units. */
  root: Spot;
  scale: number;
  palette: Palette;
  /** Everything that stands still, before and after the sky has caught fire. */
  winter: HTMLCanvasElement;
  blaze: HTMLCanvasElement;
  leaves: Sprites;
  flowers: Sprites;
  /** One picture for each group. */
  crownInLeaf: Sprites;
  crownInFlower: Sprites;
  carpet: HTMLCanvasElement;
  animal: HTMLCanvasElement;
}

/** Room around the crown, in the units of the tree. */
const CROWN = { left: 590, top: 1100, width: 1260, height: 880 } as const;
const GROUND = 0.9;
/** Radius of the sun, in the units of the tree. */
const DISC = 250;
/** From here on the words are next to the tree instead of above it. */
const WIDE = 832;

/** The leaves on the ground: the same ones, lying flat. */
function drawCarpet(pen: CanvasRenderingContext2D, sprites: Sprites) {
  for (const { x, tone, sway, size, turn } of growOnce().leaves.flat()) {
    const sprite = sprites[tone];
    if (!sprite) continue;
    pen.save();
    pen.translate(x + 60 + Math.sin(sway * 7) * 90, 2 + turn * 26);
    pen.rotate(sway);
    pen.scale(size / 150, size / 190);
    pen.drawImage(sprite, -50, -50, 100, 100);
    pen.restore();
  }
}

/** The still parts of the picture: sky, sun, hills, wood and ground. */
function drawBackdrop(pen: CanvasRenderingContext2D, { size, root, scale }: Pick<Stage, "size" | "root" | "scale">, palette: Palette, isBlaze: boolean) {
  const { width, height } = size;
  pen.fillStyle = isBlaze ? palette.fire : palette.sky;
  pen.fillRect(0, 0, width, height);
  pen.lineWidth = 2;
  pen.strokeStyle = isBlaze ? palette.fireStrokes : palette.strokes;
  pen.stroke(combStrokes(size));
  const disc = { x: root.x + 150 * scale, y: root.y - 610 * scale };
  drawDisc(pen, disc, DISC * scale, isBlaze ? palette.discOnFire : palette.disc, isBlaze ? palette.fire : palette.sky);
  const [far, near] = isBlaze ? palette.hillsOnFire : palette.hills;
  const hills = (colour: string, level: number, trees: number, gap: number, seed: string) =>
    pen.drawImage(
      sheet(size, 1.5, (own) => drawRidge(own, size, { colour, level, trees: height * trees, count: Math.ceil(width / gap) }, seed)),
      0,
      0,
      width,
      height,
    );
  hills(far, 0.8, 0.08, 46, "far hills");
  hills(near, 0.86, 0.13, 84, "near hills");
}

type Place = Pick<Stage, "size" | "root" | "scale">;

/** Where the tree stands. `words` is the room at the top for text, on a phone. */
function placeTree(size: Size, words: number): Place {
  const isWide = size.width >= WIDE;
  const crown = isWide ? size.height * 0.84 : size.height * GROUND - words;
  return {
    size,
    scale: Math.min(crown / 1040, size.width / (isWide ? 1500 : 860)),
    root: { x: size.width * (isWide ? 0.7 : 0.5), y: size.height * GROUND },
  };
}

/** One picture for each group of leaves or flowers, all at rest. */
function* crownPictures(groups: readonly (readonly Hanging[])[], scale: number, density: number, drawOne: (pen: CanvasRenderingContext2D, piece: Hanging) => void) {
  const pictures: HTMLCanvasElement[] = [];
  for (const group of groups) {
    const picture = sheet({ width: CROWN.width * scale, height: CROWN.height * scale }, density, (pen) => {
      pen.scale(scale, scale);
      pen.translate(CROWN.left, CROWN.top);
      for (const piece of group) drawOne(pen, piece);
    });
    pictures.push(picture);
    yield;
  }
  return pictures;
}

/** The two still pictures, with and without fire in the sky. */
function* backdrops(place: Place, palette: Palette, density: number, onTree: (draw: (pen: CanvasRenderingContext2D) => void) => HTMLCanvasElement) {
  const { size, root, scale } = place;
  const wood = onTree((pen) => {
    pen.fillStyle = palette.wood;
    drawWood(pen, growOnce().tree.branches);
  });
  const paintOne = (isBlaze: boolean) =>
    sheet(size, density, (pen) => {
      drawBackdrop(pen, place, palette, isBlaze);
      pen.drawImage(wood, 0, 0, size.width, size.height);
      drawGround(pen, size, { level: root.y, scale: Math.max(0.55, scale), from: 0, colour: palette.wood, furrow: palette.furrow });
    });
  yield;
  const winter = paintOne(false);
  yield;
  return { winter, blaze: paintOne(true) };
}

/** Paints everything that does not change while scrolling, a piece at a time. */
export function* setStage(size: Size, isNight: boolean, density: number, words = 0): Steps<Stage> {
  const palette = isNight ? NIGHT : DAY;
  const place = placeTree(size, words);
  const { root, scale } = place;
  const onTree = (draw: (pen: CanvasRenderingContext2D) => void) =>
    sheet(size, density, (pen) => {
      pen.translate(root.x, root.y);
      pen.scale(scale, scale);
      draw(pen);
    });
  const { leaves, flowers } = growOnce();
  yield;
  const spriteDensity = Math.max(1, scale * density);
  const leafSprites = palette.leaves.map((colour) => leafSprite(colour, spriteDensity));
  const flowerSprites = palette.flowers.map((tones) => flowerSprite(tones, palette.wood, spriteDensity));
  yield;
  return {
    ...place,
    palette,
    ...(yield* backdrops(place, palette, density, onTree)),
    leaves: leafSprites,
    flowers: flowerSprites,
    crownInLeaf: yield* crownPictures(leaves, scale, density, (pen, leaf) => drawLeaf(pen, leafSprites, leaf, 0)),
    crownInFlower: yield* crownPictures(flowers, scale, density, (pen, flower) => drawFlower(pen, flowerSprites, flower, 1)),
    carpet: onTree((pen) => drawCarpet(pen, leafSprites)),
    animal: sheet({ width: CREATURE_WIDTH, height: CREATURE_HEIGHT }, density, () => undefined),
  };
}

const TOOTH = 7;

/** A disc whose edge is scraped by a comb: every other row runs a little ahead. */
function scrapedDisc({ width, height }: Size, { x, y }: Spot, reach: number): Path2D {
  const shape = new Path2D();
  for (let row = 0; row * TOOTH < height; row++) {
    const middle = (row + 0.5) * TOOTH;
    const across = Math.sqrt(Math.max(0, reach * reach - (middle - y) ** 2));
    if (!across) continue;
    const ahead = row % 2 ? 0 : 26 + ((row * 37) % 60);
    const [left, right] = [Math.max(-2, x - across - ahead), Math.min(width + 2, x + across + ahead)];
    shape.rect(left, row * TOOTH, right - left, TOOTH + 0.5);
  }
  return shape;
}

function drawStill(pen: CanvasRenderingContext2D, { size, winter, blaze, root, scale }: Stage, progress: number) {
  const { width, height } = size;
  const caught = ramp(CATCH[0], CATCH[1], progress);
  if (caught < 1) pen.drawImage(winter, 0, 0, width, height);
  if (!caught) return;
  pen.save();
  if (caught < 1) pen.clip(scrapedDisc(size, { x: root.x, y: root.y - 560 * scale }, Math.hypot(width, height) * 1.05 * caught));
  pen.drawImage(blaze, 0, 0, width, height);
  pen.restore();
}

/** Goes through the groups. One that is at rest is a picture, and one that is moving is drawn piece by piece. */
function drawCrown(
  pen: CanvasRenderingContext2D,
  groups: readonly (readonly Hanging[])[],
  stateOf: (group: number) => "gone" | "picture" | "moving",
  pictures: Sprites,
  drawOne: (piece: Hanging) => void,
) {
  groups.forEach((group, index) => {
    const state = stateOf(index);
    const picture = pictures[index];
    if (state === "picture" && picture) pen.drawImage(picture, -CROWN.left, -CROWN.top, CROWN.width, CROWN.height);
    else if (state === "moving") group.forEach(drawOne);
  });
}

function drawLeaves(pen: CanvasRenderingContext2D, { leaves, crownInLeaf }: Stage, progress: number) {
  const stateOf = (group: number) => {
    if (leafFall(progress, group / GROUPS) === 0) return "picture";
    return leafFall(progress, (group + 1) / GROUPS) === 1 ? "gone" : "moving";
  };
  drawCrown(pen, growOnce().leaves, stateOf, crownInLeaf, (leaf) => drawLeaf(pen, leaves, leaf, progress));
}

function drawFlowers(pen: CanvasRenderingContext2D, { flowers, crownInFlower }: Stage, progress: number) {
  const stateOf = (group: number) => {
    if (flowerOpen(progress, group / GROUPS) === 0) return "gone";
    return progress >= mix(BLOOM[0], BLOOM[1], (group + 1) / GROUPS) + OPENING ? "picture" : "moving";
  };
  drawCrown(pen, growOnce().flowers, stateOf, crownInFlower, (flower) => drawFlower(pen, flowers, flower, progress));
}

const LOOSE = Array.from({ length: 16 }, (_, index) => ({ x: ((index * 137) % 900) - 450, start: 0.66 + ((index * 61) % 100) / 380, tone: index % 3, sway: index }));

/** The first petals let go while the last flowers open. */
function drawLoosePetals(pen: CanvasRenderingContext2D, { palette }: Stage, progress: number) {
  for (const { x, start, tone, sway } of LOOSE) {
    const fall = Math.min(1, (progress - start) / 0.2);
    if (fall <= 0) continue;
    pen.save();
    pen.translate(x + Math.sin(fall * 7 + sway) * 60 * (1 - fall), mix(-520 - (sway % 5) * 60, 10, fall));
    pen.rotate(sway + fall * 5);
    pen.fillStyle = palette.flowers[tone]?.[0] ?? palette.fire;
    drawPetal(pen, 44, fall === 1 ? 0.6 : Math.cos(fall * 8 + sway));
    pen.restore();
  }
}

interface Walk {
  animal: Animal | undefined;
  /** Left edge at the start, how far it walks, both in shares of the width, and its size. */
  from: number;
  far: number;
  scale: number;
}

function drawWalk(pen: CanvasRenderingContext2D, { animal: layer, size, root, palette }: Stage, { animal, from, far, scale }: Walk, progress: number) {
  const layerPen = layer.getContext("2d");
  if (!animal || !layerPen) return;
  const walked = progress * far * size.width;
  layerPen.clearRect(0, 0, CREATURE_WIDTH, CREATURE_HEIGHT);
  layerPen.fillStyle = palette.wood;
  layerPen.strokeStyle = palette.wood;
  paint(layerPen, animal, beatsAfter(animal.species, walked / scale));
  pen.drawImage(layer, from * size.width + walked, root.y - 163 * scale, CREATURE_WIDTH * scale, CREATURE_HEIGHT * scale);
}

/** One frame. `progress` runs from 0 to 1. */
export function drawPalash(pen: CanvasRenderingContext2D, stage: Stage, progress: number): void {
  const { size, root, scale, carpet } = stage;
  drawStill(pen, stage, progress);
  const covered = ramp(FALL[0] + FALLING, FALL[1] + FALLING, progress) * (1 - ramp(SWEPT[0], SWEPT[1], progress));
  if (covered) {
    pen.globalAlpha = covered;
    pen.drawImage(carpet, 0, 0, size.width, size.height);
    pen.globalAlpha = 1;
  }
  pen.save();
  pen.translate(root.x, root.y);
  pen.scale(scale, scale);
  drawLeaves(pen, stage, progress);
  drawFlowers(pen, stage, progress);
  drawLoosePetals(pen, stage, progress);
  pen.restore();
  const isWide = size.width >= WIDE;
  const find = (species: Animal["species"]) => theHerd().find((animal) => animal.species === species);
  drawWalk(pen, stage, { animal: find("deer"), from: isWide ? 0.02 : -0.24, far: isWide ? 0.42 : 0.68, scale: isWide ? 0.95 : 0.46 }, progress);
  drawWalk(pen, stage, { animal: find("tortoise"), from: isWide ? 0.86 : 0.75, far: 0.05, scale: isWide ? 0.6 : 0.32 }, progress);
}
