import { buildQr, currentStep, STEP_SECONDS } from "@bitotsav/shared";
import { useEffect, useState } from "react";
import { serverNow } from "../lib/clock.ts";
import type { Device } from "../lib/device.ts";
import { QrCode } from "./QrCode.tsx";

const STEP_MS = STEP_SECONDS * 1000;

/** Keeps the screen on while the pass is showing, so it does not dim in the queue. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    const hold = async () => {
      if (document.hidden) return;
      lock = await navigator.wakeLock?.request("screen").catch(() => undefined);
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, []);
}

export function LiveQr({ cert, device }: { cert: string; device: Device }) {
  const [code, setCode] = useState<{ text: string; step: number; left: number }>();
  const [hasFailed, setHasFailed] = useState(false);
  useWakeLock();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let isGone = false;
    const draw = async () => {
      const now = serverNow();
      const left = STEP_MS - (now % STEP_MS);
      try {
        const text = await buildQr(cert, now, device.sign);
        if (!isGone) setCode({ text, step: currentStep(now), left });
      } catch {
        if (!isGone) setHasFailed(true);
      }
      if (!isGone) timer = setTimeout(draw, left + 20);
    };
    const wake = () => {
      if (document.hidden) return;
      clearTimeout(timer);
      void draw();
    };
    void draw();
    // Timers stop while a phone sleeps, so a stale code is replaced the moment it wakes.
    document.addEventListener("visibilitychange", wake);
    return () => {
      isGone = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [cert, device]);

  if (hasFailed) return <p role="alert">This phone could not draw your code. Use the eight characters below instead.</p>;
  if (!code) return <div className="qr" />;
  return (
    <div>
      <QrCode text={code.text} label="Your pass. Hold it up to the gate phone." />
      <div className="tick" aria-hidden="true">
        <span key={code.step} style={{ animationDuration: `${code.left}ms` }} />
      </div>
    </div>
  );
}
