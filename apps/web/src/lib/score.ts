import openingFile from "../sound/opening.mp3";
import { loadSound, soundOutput, wakeSound } from "./sound.ts";

/** Further apart than this, and the ear notices. */
const SLACK_SECONDS = 0.15;
const RISE_SECONDS = 0.08;
/** How long to wait for the browser's answer. It comes at once when the answer is yes. */
const ANSWER_MS = 150;

/** True when the browser lets this page make sound before anyone has touched it. */
export async function canPlayUnasked(): Promise<boolean> {
  const audio = wakeSound();
  if (!audio) return false;
  if (audio.state !== "running") await Promise.race([audio.resume().catch(() => undefined), new Promise((done) => setTimeout(done, ANSWER_MS))]);
  return (audio.state as AudioContextState) === "running";
}

export interface Score {
  /** Plays along with the film, which is this far. Starts the music, or moves it when it has drifted. */
  follow: (filmSeconds: number) => void;
  stop: (fadeSeconds: number) => void;
}

/** The music of the opening. When its file is late or missing, the film goes on without it. */
export function makeScore(): Score {
  let music: AudioBuffer | undefined;
  let voice: { source: AudioBufferSourceNode; gain: GainNode; startedAt: number } | undefined;
  let isStopped = false;
  loadSound(openingFile).then(
    (loaded) => {
      music = loaded;
    },
    () => undefined,
  );

  const hush = (fadeSeconds: number) => {
    const audio = wakeSound();
    if (!voice || !audio) return;
    const end = audio.currentTime + fadeSeconds;
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, audio.currentTime);
    voice.gain.gain.linearRampToValueAtTime(0, end);
    voice.source.stop(end);
    voice = undefined;
  };

  const follow = (filmSeconds: number) => {
    const audio = wakeSound();
    if (isStopped || !audio || !music || audio.state !== "running" || filmSeconds >= music.duration) return;
    const now = audio.currentTime;
    if (voice && Math.abs(now - voice.startedAt - filmSeconds) < SLACK_SECONDS) return;
    hush(RISE_SECONDS);
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    source.buffer = music;
    gain.gain.setValueAtTime(filmSeconds > 0 ? 0 : 1, now);
    gain.gain.linearRampToValueAtTime(1, now + RISE_SECONDS);
    source.connect(gain).connect(soundOutput(audio));
    source.start(now, filmSeconds);
    voice = { source, gain, startedAt: now - filmSeconds };
  };

  return {
    follow,
    stop: (fadeSeconds) => {
      isStopped = true;
      hush(fadeSeconds);
    },
  };
}
