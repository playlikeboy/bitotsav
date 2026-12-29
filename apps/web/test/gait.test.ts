import { describe, expect, test } from "vitest";
import { drawCreature, SPECIES } from "../src/art/creatures.ts";
import { beatsAfter, footAt, groundInBeat, paint, pose, prepare } from "../src/art/gait.ts";
import type { Point } from "../src/art/trace.ts";

/** A pen that only remembers where it went, one list for each filled or drawn path. */
function recorder() {
  const paths: Point[][] = [];
  const add = (x: number, y: number) => void paths.at(-1)?.push([x, y]);
  const pen = {
    beginPath: () => void paths.push([]),
    moveTo: add,
    lineTo: add,
    arc: add,
    fill: () => undefined,
    stroke: () => undefined,
  };
  return { paths, pen: pen as unknown as CanvasRenderingContext2D };
}

/** The sole of the leg that is on the ground at the start of a beat, in the drawing of each animal. */
const SOLES = { elephant: [67, 161], bull: [71, 164], deer: [80, 165], peacock: [146, 162], tortoise: [59, 148] } as const;

describe("a walking animal", () => {
  test.each(Object.entries(SOLES))("the %s does not slide: a planted foot stays where it is on the ground", (species, [x, y]) => {
    const kind = species as keyof typeof SOLES;
    const places = [0, 0.1, 0.25, 0.4, 0.55].map((beat) => {
      const walked = beat * groundInBeat(kind);
      return pose(kind, beatsAfter(kind, walked)).at([x, y])[0] + walked;
    });
    for (const place of places) expect(place).toBeCloseTo(places[0] ?? 0, 5);
  });

  test("a foot is on the ground for most of the step, and in the air for the rest", () => {
    expect(footAt(0.3).lift).toBe(0);
    expect(footAt(0.8).lift).toBeGreaterThan(0.9);
    expect(footAt(1.3).reach).toBeCloseTo(footAt(0.3).reach, 9);
  });

  test("the step has no jump where it starts again", () => {
    expect(footAt(0.99999).reach).toBeCloseTo(footAt(0).reach, 3);
  });

  test.each(SPECIES)("the %s without vigour is the still drawing", (species) => {
    const animal = prepare(drawCreature("still", undefined, species));
    const { paths, pen } = recorder();
    paint(pen, animal, 0.37, 0);
    const body = paths[animal.farLegs.length];
    expect(body).toHaveLength(animal.body.length);
    body?.forEach(([x, y], index) => {
      expect(x).toBeCloseTo(animal.body[index]?.[0] ?? Number.NaN, 6);
      expect(y).toBeCloseTo(animal.body[index]?.[1] ?? Number.NaN, 6);
    });
  });
});
