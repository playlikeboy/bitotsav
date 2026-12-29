import { distance } from "./campus.ts";
import { findRoute, headingFrom, LOOK_METRES, lengths, nearestOn, type Route, type Spot, spotAt } from "./route.ts";

/* Follows someone along a route, one reading from their phone at a time. */

/** Which way the route runs a little ahead of someone, so the map can turn to face it. */
export function headingAt({ line }: Route, along: number): number {
  const alongs = lengths(line);
  const metres = alongs.at(-1) ?? 0;
  const from = Math.min(along, Math.max(0, metres - LOOK_METRES));
  return headingFrom(spotAt(line, alongs, from), spotAt(line, alongs, from + LOOK_METRES));
}

export interface Progress {
  /** The nearest spot on the route. */
  at: Spot;
  along: number;
  /** Metres away from the route. */
  off: number;
  left: number;
  /** Index of the step that comes next. */
  next: number;
  toNext: number;
}

const PASSED_METRES = 3;
/** Where a route passes one spot twice, the part nearest to the last reading wins. */
const JUMP_COST = 0.05;

export function follow(route: Route, at: Spot, lastAlong = 0): Progress {
  const alongs = lengths(route.line);
  let best = { at: route.line[0] as Spot, along: 0, off: Number.POSITIVE_INFINITY, cost: Number.POSITIVE_INFINITY };
  route.line.slice(1).forEach((end, index) => {
    const start = route.line[index] as Spot;
    const spot = nearestOn(at, start, end);
    const off = distance(at, spot);
    const along = (alongs[index] as number) + distance(start, spot);
    const cost = off + Math.abs(along - lastAlong) * JUMP_COST;
    if (cost < best.cost) best = { at: spot, along, off, cost };
  });
  const found = route.steps.findIndex((step) => step.along > best.along + PASSED_METRES);
  const next = found < 0 ? route.steps.length - 1 : found;
  const { cost: _, ...where } = best;
  return { ...where, left: Math.max(0, route.metres - best.along), next, toNext: Math.max(0, (route.steps[next]?.along ?? 0) - best.along) };
}

export interface Walk {
  route: Route;
  progress: Progress;
  /** Readings in a row that were off the route. One bad reading is only the phone guessing. */
  strays: number;
  reroutes: number;
  hasArrived: boolean;
}

const OFF_ROUTE_METRES = 30;
const WORST_ACCURACY = 40;
const STRAYS_TO_REROUTE = 2;
const ARRIVE_METRES = 15;
/** A place is the middle of a building or lawn, so its edge counts as being there. */
const EDGE_SHARE = 0.4;

const isThere = (route: Route, progress: Progress) => progress.left <= ARRIVE_METRES + route.tail * EDGE_SHARE;

export function startWalk(from: Spot, to: Spot, reroutes = 0): Walk {
  const route = findRoute(from, to);
  const progress = follow(route, from);
  return { route, progress, strays: 0, reroutes, hasArrived: isThere(route, progress) };
}

/** Takes one reading from the phone. Poor readings get more room before anyone is sent another way. */
export function continueWalk(walk: Walk, at: Spot, accuracy: number): Walk {
  if (walk.hasArrived) return walk;
  const progress = follow(walk.route, at, walk.progress.along);
  const isOff = progress.off > OFF_ROUTE_METRES + Math.min(accuracy, WORST_ACCURACY) / 2;
  if (!isOff) return { ...walk, progress, strays: 0, hasArrived: isThere(walk.route, progress) };
  if (walk.strays + 1 < STRAYS_TO_REROUTE) return { ...walk, strays: walk.strays + 1 };
  return startWalk(at, walk.route.line.at(-1) as Spot, walk.reroutes + 1);
}
