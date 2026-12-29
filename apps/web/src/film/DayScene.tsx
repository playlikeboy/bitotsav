import { useCallback, useEffect, useRef } from "react";
import { DAYLIGHT } from "./daylight.ts";
import { useScrubbed, WIND } from "./useScrubbed.ts";

/** The campus at one moment of the day, from 0 in the morning to 1 at night. */
export default function DayScene({ share }: { share: number }) {
  const latest = useRef(share);
  const now = useCallback(() => latest.current, []);
  const canvas = useScrubbed(DAYLIGHT, now);
  useEffect(() => {
    latest.current = share;
    canvas.current?.dispatchEvent(new Event(WIND));
  }, [share, canvas]);
  return <canvas ref={canvas} className="scene" aria-hidden="true" />;
}
