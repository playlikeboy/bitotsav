import { useMemo, useState } from "react";
import { useFilm } from "../art/useFilm.ts";
import { openingReel, type Reel, SHARPNESS } from "./opening.ts";
import { FILM_SECONDS, isTooSlow } from "./timeline.ts";

/** For a phone that cannot keep up: a softer picture that moves better. */
const SOFT = 1;

/** The picture of the opening. The words, the bars and the Skip button belong to `Opening`. */
export default function Film({ onCue, onEnd }: Reel) {
  const [sharpness, setSharpness] = useState(SHARPNESS);
  const draw = useMemo(() => {
    const paint = openingReel({ onCue, onEnd });
    const times: number[] = [];
    return (...[pen, frame]: Parameters<typeof paint>) => {
      paint(pen, frame);
      times.push(frame.seconds);
      if (isTooSlow(times)) setSharpness(SOFT);
    };
  }, [onCue, onEnd]);
  const canvas = useFilm(draw, true, { until: FILM_SECONDS, sharpness });
  return <canvas ref={canvas} className="film-picture" aria-hidden="true" />;
}
