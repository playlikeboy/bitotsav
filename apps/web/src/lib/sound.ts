/*
 * All the sound of the site. The small sounds are one file, cut up by `kit.json`. Two tones for the
 * gate are made on the spot, because a crowded gate cannot wait for a file and must never be silent.
 */
import { useSyncExternalStore } from "react";
import PLACES from "../sound/kit.json";
import kitFile from "../sound/kit.mp3";

export type SoundName = keyof typeof PLACES;

const KEY = "sound";
const listeners = new Set<() => void>();
let isOn: boolean | undefined;
let context: AudioContext | undefined;
/** Everything except the gate goes through here, so that the switch also ends what is already playing. */
let master: GainNode | undefined;
/** Short, but long enough not to click. */
const HUSH_SECONDS = 0.04;

/** On until someone turns it off. It covers sound and vibration, everywhere except at the gate. */
export function isSoundOn(): boolean {
  if (isOn !== undefined) return isOn;
  try {
    isOn = localStorage.getItem(KEY) !== "off";
  } catch {
    isOn = true;
  }
  return isOn;
}

export function setSoundOn(next: boolean): void {
  isOn = next;
  if (context) master?.gain.setTargetAtTime(next ? 1 : 0, context.currentTime, HUSH_SECONDS);
  // An empty pattern ends a buzz that is still going.
  if (!next && typeof navigator.vibrate === "function") navigator.vibrate(0);
  try {
    localStorage.setItem(KEY, next ? "on" : "off");
  } catch {
    // Kept for this visit only.
  }
  for (const listener of listeners) listener();
}

const watch = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useSoundOn = (): boolean => useSyncExternalStore(watch, isSoundOn);

/** Browsers only allow sound after a tap, so this is called from one. */
export function wakeSound(): AudioContext | undefined {
  try {
    context ??= new AudioContext();
    if (context.state !== "running") void context.resume();
  } catch {
    return undefined;
  }
  return context;
}

/** Where to send a sound. */
export function soundOutput(audio: AudioContext): AudioNode {
  if (!master) {
    master = audio.createGain();
    master.connect(audio.destination);
  }
  return master;
}

/** Older browsers cannot say whether someone has just tapped. They then get the benefit of the doubt. */
const wasJustTapped = () => navigator.userActivation?.isActive ?? true;

/** Fetches a sound and unpacks it. That needs no tap, so it is ready when the first one comes. */
export async function loadSound(url: string): Promise<AudioBuffer> {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`${url} answered ${reply.status}`);
  return new OfflineAudioContext(1, 1, 48_000).decodeAudioData(await reply.arrayBuffer());
}

let kit: AudioBuffer | undefined;
let isLoading = false;

export async function loadKit(): Promise<void> {
  if (kit || isLoading) return;
  isLoading = true;
  try {
    kit = await loadSound(kitFile);
  } catch {
    // No signal, or a browser without this format. The site is silent, and the next tap tries again.
  } finally {
    isLoading = false;
  }
}

interface Playing {
  volume?: number;
  /** Seconds from now. */
  delay?: number;
  /** 1 is as recorded. Higher is faster and higher. */
  rate?: number;
}

/** Plays a small sound, and says whether it did. */
export function play(name: SoundName, { volume = 1, delay = 0, rate = 1 }: Playing = {}): boolean {
  if (!isSoundOn()) return false;
  const audio = wakeSound();
  if (!audio) return false;
  if (!kit) {
    void loadKit();
    return false;
  }
  // Without a tap the sound would wait, and come out much later with the next tap.
  if (audio.state !== "running" && !wasJustTapped()) return false;
  const [start = 0, length = 0] = PLACES[name];
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = kit;
  source.playbackRate.value = rate;
  gain.gain.value = volume;
  source.connect(gain).connect(soundOutput(audio));
  source.start(audio.currentTime + delay, start, length);
  return true;
}

interface Tone {
  delay?: number;
  type?: OscillatorType;
  /** The gate can always be heard. */
  isGate?: boolean;
}

function tone(from: number, to: number, seconds: number, volume: number, { delay = 0, type = "sine", isGate = true }: Tone = {}) {
  const audio = wakeSound();
  if (!audio) return;
  const start = audio.currentTime + delay;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  oscillator.connect(gain).connect(isGate ? audio.destination : soundOutput(audio));
  oscillator.start(start);
  oscillator.stop(start + seconds);
}

/** A drum has to answer every hit, so until its file is here it is made on the spot. */
export function playDhol(side: "deep" | "sharp", playing: Playing = {}): void {
  if (play(side, playing) || kit || !isSoundOn()) return;
  if (side === "deep") tone(150, 48, 0.28, 0.9, { isGate: false });
  else tone(420, 210, 0.09, 0.45, { type: "triangle", isGate: false });
}

export const playAdmit = (): void => {
  tone(660, 660, 0.09, 0.4);
  tone(990, 990, 0.16, 0.4, { delay: 0.1 });
};
export const playRefuse = (): void => {
  tone(190, 170, 0.22, 0.6, { type: "square" });
  tone(190, 150, 0.32, 0.6, { delay: 0.28, type: "square" });
};
