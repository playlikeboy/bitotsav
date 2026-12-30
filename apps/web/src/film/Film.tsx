import { useMemo, useState } from "react";
import { useFilm } from "../art/useFilm.ts";
import { openingReel, type Reel, SHARPNESS } from "./opening.ts";
import { FILM_SECONDS, isTooSlow } from "./timeline.ts";

/** For a phone that cannot keep up: a softer picture that moves better. */
const SOFT = 1;

export interface FilmProps extends Reel {
  /** Called on every frame, so that the music can keep up. It has to stay the same function. */
  onTime: (seconds: number) => void;
}

/** The picture of the opening. The words, the bars and the buttons belong to `Opening`. */
export default function Film({ onCue, onEnd, onTime }: FilmProps) {
  const [sharpness, setSharpness] = useState(SHARPNESS);
  const draw = useMemo(() => {
    const paint = openingReel({ onCue, onEnd });
    const times: number[] = [];
    return (...[pen, frame]: Parameters<typeof paint>) => {
      paint(pen, frame);
      onTime(frame.seconds);
      times.push(frame.seconds);
      if (isTooSlow(times)) setSharpness(SOFT);
    };
  }, [onCue, onEnd, onTime]);
  const canvas = useFilm(draw, true, { until: FILM_SECONDS, sharpness });
  return <canvas ref={canvas} className="film-picture" aria-hidden="true" />;
}
