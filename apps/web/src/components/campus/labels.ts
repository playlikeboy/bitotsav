import type { Place } from "@bitotsav/shared";
import { type Point, turned } from "./camera.ts";

export interface Pin {
  id: string;
  at: Point;
  label: string;
  kind: Place["kind"] | "guess" | "answer";
}

export const LABEL_OFFSET = 14;
const LABEL_HEIGHT = 18;
const LETTER_WIDTH = 7.2;
const PIN_RADIUS = 9;
const ORDER: readonly Pin["kind"][] = ["answer", "guess", "venue", "food", "help", "landmark", "hostel"];

/** Labels are placed most important first, and one that would cover another label or pin waits for a closer zoom. */
export function visibleLabels(pins: readonly Pin[], unit: number, bearing: number, selectedId: string | null | undefined): Set<string> {
  const placed: { left: number; right: number; y: number }[] = [];
  // Labels stay upright when the map turns, so they are compared where they land on the screen.
  const dots = pins.map((pin) => {
    const [x, y] = turned(pin.at, -bearing);
    return { id: pin.id, x: x / unit, y: y / unit };
  });
  const rank = (pin: Pin) => (pin.id === selectedId ? -1 : ORDER.indexOf(pin.kind));
  const shown = pins
    .map((pin, index) => ({ pin, dot: dots[index] as { x: number; y: number } }))
    .toSorted((a, b) => rank(a.pin) - rank(b.pin))
    .filter(({ pin, dot: { x, y } }) => {
      const left = x + LABEL_OFFSET;
      const box = { left: left - 24, right: left + pin.label.length * LETTER_WIDTH, y };
      const isClearOfLabels = placed.every((other) => Math.abs(other.y - y) > LABEL_HEIGHT || other.right < box.left || other.left > box.right);
      const isClearOfPins = dots.every((dot) => dot.id === pin.id || Math.abs(dot.y - y) > LABEL_HEIGHT || dot.x < left - PIN_RADIUS || dot.x > box.right + PIN_RADIUS);
      const isFree = pin.id === selectedId || (isClearOfLabels && isClearOfPins);
      if (isFree) placed.push(box);
      return isFree;
    });
  return new Set(shown.map(({ pin }) => pin.id));
}
