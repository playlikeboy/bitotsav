import { useCallback, useEffect, useState } from "react";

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

/** Reads directions aloud with the phone's own voice. Off until someone asks for it, then remembered. */
export function useVoice(text: string): { isOn: boolean; toggle: () => void } {
  const [isOn, setIsOn] = useState(wasOn);

  useEffect(() => {
    if (!isOn) return undefined;
    const words = new SpeechSynthesisUtterance(text);
    words.lang = "en-IN";
    speechSynthesis.speak(words);
    // The next instruction, or the end of the walk, cuts this one short.
    return () => speechSynthesis.cancel();
  }, [isOn, text]);

  const toggle = useCallback(() => {
    const next = !isOn;
    setIsOn(next);
    try {
      localStorage.setItem(KEY, next ? ON : "off");
    } catch {
      // Remembered for this walk only.
    }
  }, [isOn]);
  return { isOn, toggle };
}
