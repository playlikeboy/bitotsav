import { readFileSync } from "node:fs";
import { describe, expect, test, vi } from "vitest";
import { FILM_SECONDS, LANDS_AT } from "../src/film/timeline.ts";
import { buzz, soundOf } from "../src/lib/feel.ts";
import { isSoundOn, setSoundOn } from "../src/lib/sound.ts";
import PLACES from "../src/sound/kit.json";

/** Just enough of an element for `soundOf`: what it matches, itself or further out. */
function control(kinds: readonly string[], { pressed, checked }: { pressed?: string; checked?: boolean } = {}): Element {
  const isOne = (selector: string) => selector.split(",").some((part) => kinds.includes(part.trim()));
  const element = {
    checked,
    matches: isOne,
    closest: (selector: string) => (isOne(selector) ? element : null),
    getAttribute: (name: string) => (name === "aria-pressed" ? (pressed ?? null) : null),
  };
  return element as unknown as Element;
}

describe("the sound of a tap", () => {
  test("links and buttons tap, and the words around them are silent", () => {
    expect(soundOf(control(["button"]))).toBe("tap");
    expect(soundOf(control(["a[href]"]))).toBe("tap");
    expect(soundOf(control(["p"]))).toBeNull();
  });

  test("a star sounds like what it is about to become", () => {
    expect(soundOf(control(["button", ".star"], { pressed: "false" }))).toBe("on");
    expect(soundOf(control(["button", ".star"], { pressed: "true" }))).toBe("off");
  });

  test("a box sounds like what it has become", () => {
    expect(soundOf(control(["input[type=checkbox]", "input"], { checked: true }))).toBe("on");
    expect(soundOf(control(["input[type=checkbox]", "input"], { checked: false }))).toBe("off");
  });

  test("a drum makes its own sound, and only that", () => {
    expect(soundOf(control(["button", "[data-quiet]"]))).toBeNull();
  });
});

describe("the switch", () => {
  test("is on at first, is remembered, and stops the buzz too", () => {
    const saved = new Map<string, string>();
    const vibrate = vi.fn();
    vi.stubGlobal("localStorage", { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) });
    vi.stubGlobal("navigator", { vibrate, userActivation: { hasBeenActive: true, isActive: true } });
    expect(isSoundOn()).toBe(true);
    buzz(8);
    setSoundOn(false);
    buzz(8);
    expect(isSoundOn()).toBe(false);
    expect(saved.get("sound")).toBe("off");
    // The 0 ends a buzz that is still going. The second 8 never gets through.
    expect(vibrate.mock.calls).toEqual([[8], [0]]);
    setSoundOn(true);
    vi.unstubAllGlobals();
  });
});

const read = (path: string) => readFileSync(new URL(path, import.meta.url));

describe("the files", () => {
  test("the small sounds do not overlap, and together they are small", () => {
    const places = Object.values(PLACES).toSorted(([a = 0], [b = 0]) => a - b);
    for (const [index, [start = 0, length = 0]] of places.entries()) expect(start + length).toBeLessThan(places[index + 1]?.[0] ?? Number.POSITIVE_INFINITY);
    expect(read("../src/sound/kit.mp3").length).toBeLessThan(90_000);
    expect(read("../src/sound/opening.mp3").length).toBeLessThan(150_000);
  });

  test("the music is written to the cues of the film", () => {
    const score = read("../sound/score.py").toString();
    const beat = Number(score.match(/^BEAT = ([\d.]+)$/m)?.[1]);
    expect(score).toContain(`LANDS, NAME, LEAVES = ${LANDS_AT}, ${LANDS_AT} + 8 * BEAT, ${LANDS_AT} + 13 * BEAT`);
    expect(LANDS_AT + 8 * beat).toBeCloseTo(4.7, 1);
    expect(LANDS_AT + 13 * beat).toBeCloseTo(6.6, 1);
    expect(LANDS_AT + 13 * beat).toBeLessThan(FILM_SECONDS);
  });
});
