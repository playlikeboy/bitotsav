/* Small synthesised sounds, so there are no audio files to load at a crowded gate. */
let context: AudioContext | undefined;

/** Browsers only allow sound after a tap, so this is called from one. */
export function wakeSound(): AudioContext | undefined {
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
  } catch {
    return undefined;
  }
  return context;
}

function tone(from: number, to: number, seconds: number, volume: number, delay = 0, type: OscillatorType = "sine") {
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
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(start + seconds);
}

/** A dhol has a deep side (dagga) and a sharp side (tilli). */
export const playDhol = (isDeep: boolean): void => (isDeep ? tone(150, 48, 0.28, 0.9) : tone(420, 210, 0.09, 0.45, 0, "triangle"));

export const playAdmit = (): void => {
  tone(660, 660, 0.09, 0.4);
  tone(990, 990, 0.16, 0.4, 0.1);
};
export const playRefuse = (): void => {
  tone(190, 170, 0.22, 0.6, 0, "square");
  tone(190, 150, 0.32, 0.6, 0.28, "square");
};
