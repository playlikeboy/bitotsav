import { describe, expect, test } from "vitest";
import { pieceAt, shower } from "../src/film/drift.ts";
import { cameraAt, petalAt } from "../src/film/opening.ts";
import { flowerOpen, leafFall } from "../src/film/palashParts.ts";
import { cueAt, FILM_SECONDS, isTooSlow, LANDS_AT, momentAt } from "../src/film/timeline.ts";
import { growTree } from "../src/film/tree.ts";

const PHONE = { width: 390, height: 844 };
const DESK = { width: 1440, height: 900 };
const steps = (count: number) => Array.from({ length: count + 1 }, (_, index) => index / count);

describe("the opening", () => {
  test("starts dark with the camera close, and ends with everything uncovered", () => {
    expect(momentAt(0)).toEqual({ fall: 0, light: 0, pull: 0, sun: 0, wipe: 0 });
    expect(momentAt(FILM_SECONDS)).toEqual({ fall: 1, light: 1, pull: 1, sun: 1, wipe: 1 });
  });

  test("never runs backwards", () => {
    const moments = steps(200).map((share) => momentAt(share * FILM_SECONDS));
    moments.slice(1).forEach((moment, index) => {
      for (const part of ["fall", "light", "pull", "sun", "wipe"] as const) expect(moment[part]).toBeGreaterThanOrEqual(moments[index]?.[part] ?? 0);
    });
  });

  test("tells its lines in order, with time to read each", () => {
    const seen = steps(780).map((share) => cueAt(share * FILM_SECONDS));
    expect(seen.filter((cue, index) => cue !== seen[index - 1])).toEqual(["dark", "presents", "dark", "line", "dark", "name", "end"]);
    for (const cue of ["presents", "line", "name"]) expect(seen.filter((now) => now === cue).length / 100).toBeGreaterThan(1.2);
  });

  test("there is no light before the petal lands", () => {
    expect(momentAt(LANDS_AT).light).toBe(0);
    expect(momentAt(LANDS_AT + 0.5).light).toBeGreaterThan(0);
  });

  test.each([PHONE, DESK])("the petal falls from above the picture onto the elephant at %o", (size) => {
    const camera = cameraAt(0, size);
    expect(petalAt(0, camera, size.width).y).toBeLessThan(0);
    const { x, y } = petalAt(1, camera, size.width);
    expect([x, y]).toEqual([camera.at(160, 42).x, camera.at(160, 42).y]);
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(size.width);
  });

  test("only a run of slow frames counts as too slow, not the slow start", () => {
    const pace = (gap: number, start = 0) => Array.from({ length: 20 }, (_, index) => (index > 0 ? start : 0) + index * gap);
    expect(isTooSlow(pace(1 / 30))).toBe(false);
    expect(isTooSlow(pace(1 / 30, 0.6))).toBe(false);
    expect(isTooSlow(pace(1 / 14))).toBe(true);
    expect(isTooSlow(pace(1 / 14).slice(0, 14))).toBe(false);
  });

  test("the camera pulls back at a steady rate", () => {
    const [a, b, c] = [0, 0.5, 1].map((pull) => cameraAt(pull, PHONE).scale) as [number, number, number];
    expect(a / b).toBeCloseTo(b / c, 6);
    expect(a).toBeGreaterThan(c * 4);
  });
});

describe("petals, leaves and cotton", () => {
  test("the same seed gives the same shower", () => {
    expect(shower("wall", 12)).toEqual(shower("wall", 12));
    expect(shower("wall", 12)).not.toEqual(shower("another", 12));
  });

  test("everything comes down, and starts again from above the picture", () => {
    for (const piece of shower("wall", 20)) {
      const heights = steps(400).map((share) => pieceAt(piece, share * 40, 0.03).y);
      const rises = heights.slice(1).filter((y, index) => y < (heights[index] ?? 0));
      expect(rises.length).toBeGreaterThan(0);
      for (const y of rises) expect(y).toBeLessThan(0);
    }
  });
});

describe("the palash", () => {
  test("grows the same tree every time, and it fits its frame", () => {
    const { twigs } = growTree("palash");
    expect(growTree("palash").twigs).toEqual(twigs);
    expect(twigs.length).toBeGreaterThan(150);
    for (const { x, y } of twigs) {
      expect(Math.abs(x)).toBeLessThan(620);
      expect(y).toBeGreaterThan(-1020);
      expect(y).toBeLessThan(-150);
    }
  });

  test("every leaf is down before the first flower opens", () => {
    for (const turn of steps(10)) {
      expect(leafFall(0, turn)).toBe(0);
      expect(leafFall(0.5, turn)).toBe(1);
      expect(flowerOpen(0.5, turn)).toBe(0);
    }
  });

  test("every flower is open at the end, and at its right size", () => {
    for (const turn of steps(10)) expect(flowerOpen(1, turn)).toBeCloseTo(1, 6);
  });
});
