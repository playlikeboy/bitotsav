/*
 * What a tap feels like: a small sound, and a short buzz on phones that can. Only things that someone
 * does, and what comes of them, have one. Scrolling, hovering and a page that opens by itself do not.
 */
import { isSoundOn, loadKit, play, playDhol, type SoundName } from "./sound.ts";

interface Feeling {
  volume: number;
  /** Milliseconds of buzz, pause, buzz. */
  buzz: number | number[];
}

const FEELINGS: Readonly<Record<SoundName, Feeling>> = {
  tap: { volume: 0.8, buzz: 8 },
  on: { volume: 1, buzz: 14 },
  off: { volume: 1, buzz: 8 },
  good: { volume: 0.8, buzz: [12, 50, 24] },
  bad: { volume: 0.9, buzz: [40, 60, 40] },
  news: { volume: 0.9, buzz: [30, 60, 30] },
  stamp: { volume: 1, buzz: 35 },
  lights: { volume: 0.6, buzz: 20 },
  cheer: { volume: 1, buzz: [20, 40, 20, 40, 60] },
  deep: { volume: 1, buzz: 14 },
  sharp: { volume: 1, buzz: 7 },
};
/** The same sound twice in a row sounds like a machine, so each one is a little higher or lower. */
const SPREAD = 0.05;

const canBuzz = () => typeof navigator.vibrate === "function" && navigator.userActivation?.hasBeenActive !== false;

export function buzz(pattern: number | number[]): void {
  if (isSoundOn() && canBuzz()) navigator.vibrate(pattern);
}

export function feel(name: SoundName): void {
  const { volume, buzz: pattern } = FEELINGS[name];
  const playing = { volume, rate: 1 + (Math.random() - 0.5) * SPREAD };
  if (name === "deep" || name === "sharp") playDhol(name, playing);
  else play(name, playing);
  buzz(pattern);
}

/** Seconds after the first stroke. */
const ROLL: readonly (readonly [SoundName, number])[] = [
  ["deep", 0],
  ["sharp", 0.19],
  ["sharp", 0.29],
  ["deep", 0.39],
  ["sharp", 0.58],
  ["deep", 0.78],
];
/** A crowd that has been asked to make some noise, and the dhol that answers it. */
export function feelCheer(): void {
  feel("cheer");
  for (const [side, at] of ROLL) play(side, { volume: 0.8, delay: at });
}

const TAPPABLE = "a[href], button, summary, input[type=checkbox], input[type=radio]";
/** For things that make a sound of their own, like a drum. */
const QUIET = "[data-quiet]";

/** Which sound a tap on this makes, or none. It is asked before the page has reacted to the tap. */
export function soundOf(target: Element): SoundName | null {
  const control = target.closest(TAPPABLE);
  if (!control || control.closest(QUIET)) return null;
  // A box that is ticked has already changed by now. A button that is pressed has not.
  if (control.matches("input")) return (control as HTMLInputElement).checked ? "on" : "off";
  if (control.matches(".star")) return control.getAttribute("aria-pressed") === "true" ? "off" : "on";
  return "tap";
}

const savesData = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;
const SOON_MS = 2500;

/** One listener for every button and link there is. Returns a way to stop it. */
export function startFeeling(): () => void {
  const onClick = ({ target }: MouseEvent) => {
    const name = target instanceof Element ? soundOf(target) : null;
    if (name) feel(name);
  };
  // Before the page itself hears of the tap, because by then the button may be gone.
  document.addEventListener("click", onClick, true);
  const timer = savesData() ? undefined : setTimeout(() => isSoundOn() && void loadKit(), SOON_MS);
  return () => {
    document.removeEventListener("click", onClick, true);
    clearTimeout(timer);
  };
}
