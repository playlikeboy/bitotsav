import { useEffect } from "react";

/** Keeps the screen on while someone is following directions. Phones drop the lock whenever the page is hidden. */
export function useAwake(isNeeded: boolean): void {
  useEffect(() => {
    if (!isNeeded) return undefined;
    let lock: WakeLockSentinel | undefined;
    let isOver = false;
    const hold = async () => {
      if (document.hidden) return;
      const next = await navigator.wakeLock?.request("screen").catch(() => undefined);
      // The walk may have ended while the phone was answering.
      if (isOver) void next?.release();
      else lock = next;
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      isOver = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, [isNeeded]);
}
