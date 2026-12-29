import { cutAt, type Route, type Spot } from "@bitotsav/shared";
import { useMemo } from "react";

const draw = (line: readonly Spot[]): string => (line.length > 1 ? `M${line.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}` : "");
/** Shorter ends than this look like part of the road. */
const DOTTED_METRES = 12;

interface Drawing {
  road: string;
  /** Straight guesses across open ground, dotted because nothing on the map says how to walk there. */
  ground: string;
  turns: string;
}

function drawRoute({ line, metres, lead, tail, steps }: Route): Drawing {
  const [start, rest] = lead > DOTTED_METRES ? cutAt(line, lead) : [[], line];
  const [road, end] = tail > DOTTED_METRES ? cutAt(rest, metres - tail - (lead > DOTTED_METRES ? lead : 0)) : [rest, []];
  // A line of no length still draws its round ends, which makes a dot that keeps its size on the screen.
  const turns = steps.slice(1, -1).map(({ at }) => `M${at[0].toFixed(1)} ${at[1].toFixed(1)}h0`);
  return { road: draw(road), ground: draw(start) + draw(end), turns: turns.join("") };
}

/** A palash line scraped with a comb, laid over the roads. Give it a new `key` to draw it in again. */
export function RouteLine({ route, along = 0 }: { route: Route; along?: number }) {
  const { road, ground, turns } = useMemo(() => drawRoute(route), [route]);
  return (
    <g className="route">
      <path d={ground} className="route-ground" />
      <path d={road} pathLength={1} className="route-case" />
      <path d={road} pathLength={1} className="route-road" />
      <path d={road} className="route-comb" />
      {along > 0 && <path d={draw(cutAt(route.line, along)[0])} className="route-walked" />}
      <path d={turns} className="route-turns" />
    </g>
  );
}
