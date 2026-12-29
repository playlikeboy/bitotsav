import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

const KEY = "walk-voice";
const ON = "on";
export const CAN_SPEAK = "speechSynthesis" in window;

function wasOn(): boolean {
  try {
    return CAN_SPEAK && localStorage.getItem(KEY) === ON;
  } catch {
    return false;
  }
}

/** Some voices are made on a server, and the words say where someone is. Only voices on the phone are used. */
const ownVoice = (): SpeechSynthesisVoice | undefined => {
  const own = speechSynthesis.getVoices().filter((voice) => voice.localService && voice.lang.startsWith("en"));
  return own.find((voice) => /^en[-_]IN/.test(voice.lang)) ?? own[0];
};

// Browsers find their voices a moment after someone first asks, so this asks early.
if (CAN_SPEAK) speechSynthesis.getVoices();

const watchVoices = (listener: () => void) => {
  if (!CAN_SPEAK) return () => undefined;
  speechSynthesis.addEventListener?.("voiceschanged", listener);
  return () => speechSynthesis.removeEventListener?.("voiceschanged", listener);
};

/** Reads directions aloud with the phone's own voice. Off until someone asks for it, then remembered. */
export function useVoice(text: string): { isOn: boolean; isSilent: boolean; toggle: () => void } {
  const [isOn, setIsOn] = useState(wasOn);
  const voice = useSyncExternalStore(watchVoices, () => (CAN_SPEAK ? ownVoice() : undefined));

  useEffect(() => {
    if (!isOn || !voice) return undefined;
    const words = new SpeechSynthesisUtterance(text);
    words.voice = voice;
    words.lang = voice.lang;
    speechSynthesis.speak(words);
    // The next instruction, or the end of the walk, cuts this one short.
    return () => speechSynthesis.cancel();
  }, [isOn, text, voice]);

  const toggle = useCallback(() => {
    const next = !isOn;
    setIsOn(next);
    try {
      localStorage.setItem(KEY, next ? ON : "off");
    } catch {
      // Remembered for this walk only.
    }
  }, [isOn]);
  return { isOn, isSilent: isOn && !voice, toggle };
}
