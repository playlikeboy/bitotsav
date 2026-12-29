import { useSyncExternalStore } from "react";

const wantsLess = matchMedia("(prefers-reduced-motion: reduce)");

const watch = (listener: () => void) => {
  wantsLess.addEventListener("change", listener);
  return () => wantsLess.removeEventListener("change", listener);
};

export const isStill = (): boolean => wantsLess.matches;
/** True when the phone is set to reduce motion. */
export const useIsStill = (): boolean => useSyncExternalStore(watch, isStill);
