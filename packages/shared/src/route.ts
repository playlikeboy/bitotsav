import { CAMPUS, distance, PLACES, WALK_METRES_PER_MINUTE } from "./campus.ts";

/*
 * Walking routes over the roads and paths that the campus map already carries. Everything
 * runs on the phone, so it works with no signal and nobody's position is ever sent.
 *
 * Roads that OpenStreetMap joins share a point, so equal points are one junction. Places are
 * drawn beside the roads, so a walk may begin and end with a straight line over open ground.
 * Nobody can promise that ground is easy, so it counts for more than road, and it never
 * goes through a building.
 */
export type Spot = readonly [number, number];

export type Turn = "start" | "left" | "right" | "bear-left" | "bear-right" | "keep-left" | "keep-right" | "back" | "arrive" | "arrive-left" | "arrive-right";

export interface Step {
  turn: Turn;
  at: Spot;
  /** Metres from the start of the route. */
  along: number;
  /** Metres from here to the next step. */
  metres: number;
  /** The way to walk after this step, in degrees clockwise from north. */
  heading: number;
  /** Something to look out for: beside a turn, or ahead at the start. */
  near: string | null;
  /** The stretch after this step leaves the mapped roads. */
  isOpenGround: boolean;
}

export interface Route {
  line: readonly Spot[];
  metres: number;
  /** How much of each end is over open ground, off the road. */
  lead: number;
  tail: number;
  steps: readonly Step[];
}

interface Link {
  to: number;
  metres: number;
}
export interface Network {
  spots: readonly Spot[];
  links: readonly (readonly Link[])[];
  /** Pairs of junctions with a road between them. */
  edges: readonly (readonly [number, number])[];
  buildings: readonly Building[];
}
interface Building {
  outline: readonly Spot[];
  /** West, north, east and south edges, to rule most buildings out at once. */
  box: readonly [number, number, number, number];
}

/** A spot on the line, and the junction it is, if it is one. */
interface Stop {
  at: Spot;
  node: number | null;
}

const readLines = (path: string): Spot[][] =>
  path
    .replaceAll("Z", "")
    .split("M")
    .slice(1)
    .map((line) => line.split("L").map((point) => point.split(" ").map(Number) as unknown as Spot));

/** Numbers of the junctions in the biggest joined-up piece. Stray roads outside the campus are left out. */
function biggestPiece(links: readonly (readonly Link[])[]): Set<number> {
  const seen = new Set<number>();
  let biggest = new Set<number>();
  for (let start = 0; start < links.length; start++) {
    if (seen.has(start)) continue;
    const piece = new Set([start]);
    // A set also visits what is added to it on the way.
    for (const node of piece) for (const link of links[node] ?? []) piece.add(link.to);
    for (const node of piece) seen.add(node);
    if (piece.size > biggest.size) biggest = piece;
  }
  return biggest;
}

/** The smallest box around some spots, also used to fit a route on the screen. */
export const boxOf = (spots: readonly Spot[]): [number, number, number, number] => {
  const [xs, ys] = [spots.map((spot) => spot[0]), spots.map((spot) => spot[1])];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

export function makeNetwork(paths: readonly string[], buildings = ""): Network {
  const ids = new Map<string, number>();
  const spots: Spot[] = [];
  const links: Link[][] = [];
  const idOf = (spot: Spot): number => {
    const key = spot.join();
    const known = ids.get(key);
    if (known !== undefined) return known;
    ids.set(key, spots.length);
    spots.push(spot);
    links.push([]);
    return spots.length - 1;
  };
  for (const line of paths.flatMap(readLines)) {
    line.slice(1).forEach((spot, index) => {
      const [a, b] = [idOf(line[index] as Spot), idOf(spot)];
      if (a === b || links[a]?.some((link) => link.to === b)) return;
      const metres = distance(spots[a] as Spot, spot);
      links[a]?.push({ to: b, metres });
      links[b]?.push({ to: a, metres });
    });
  }
  const piece = biggestPiece(links);
  const edges = links.flatMap((ends, a) => (piece.has(a) ? ends.filter((link) => link.to > a).map((link) => [a, link.to] as const) : []));
  return { spots, links, edges, buildings: readLines(buildings).map((outline) => ({ outline, box: boxOf(outline) })) };
}

let campusNetwork: Network | undefined;
const getCampus = (): Network => {
  campusNetwork ??= makeNetwork([CAMPUS.layers.roads, CAMPUS.layers.paths], CAMPUS.layers.buildings);
  return campusNetwork;
};

/** The nearest spot to `at` on the straight line from `a` to `b`. */
export function nearestOn(at: Spot, a: Spot, b: Spot): Spot {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = dx * dx + dy * dy;
  const part = length ? Math.min(1, Math.max(0, ((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / length)) : 0;
  return [a[0] + dx * part, a[1] + dy * part];
}

const isLeftOf = (a: Spot, b: Spot, c: Spot) => (b[0] - a[0]) * (c[1] - a[1]) > (b[1] - a[1]) * (c[0] - a[0]);
const cross = (a: Spot, b: Spot, c: Spot, d: Spot) => isLeftOf(a, b, c) !== isLeftOf(a, b, d) && isLeftOf(c, d, a) !== isLeftOf(c, d, b);

/** Walls as pairs of corners, the last joined to the first. */
const wallsOf = (outline: readonly Spot[]) => outline.map((corner, index) => [corner, outline[(index + 1) % outline.length] as Spot] as const);
const FAR_WEST = -1e5;
const isIndoors = (at: Spot, outline: readonly Spot[]) => wallsOf(outline).filter(([a, b]) => cross(at, [FAR_WEST, at[1] + 0.5], a, b)).length % 2 === 1;

/** A place is often the middle of a building, so its own walls do not count: it has a door somewhere. */
function isWalkable(from: Spot, to: Spot, { buildings }: Network): boolean {
  const [west, north, east, south] = boxOf([from, to]);
  return buildings.every(({ outline, box }) => {
    if (box[0] > east || box[2] < west || box[1] > south || box[3] < north) return true;
    return !wallsOf(outline).some(([a, b]) => cross(from, to, a, b)) || isIndoors(from, outline) || isIndoors(to, outline);
  });
}

/** Where a spot can reach the roads. */
interface Join {
  edge: number;
  at: Spot;
  gap: number;
}
const JOIN_METRES = 100;
const MAX_JOINS = 12;

/** The nearest roads within reach that no building is in front of. If there are none, the nearest road of all. */
function joinsOf(at: Spot, network: Network): Join[] {
  const all = network.edges.map(([a, b], edge) => {
    const spot = nearestOn(at, network.spots[a] as Spot, network.spots[b] as Spot);
    return { edge, at: spot, gap: distance(at, spot) };
  });
  const near = all.filter((join) => join.gap <= JOIN_METRES).sort((a, b) => a.gap - b.gap);
  const open = near.slice(0, MAX_JOINS).filter((join) => isWalkable(at, join.at, network));
  return open.length ? open : [all.reduce((best, join) => (join.gap < best.gap ? join : best))];
}

interface Reach {
  /** What the walk to each junction costs: metres, with open ground counted for more. */
  costs: number[];
  /** The junction before each one on the way, or -1 where the walk joins the road. */
  before: number[];
  /** Which of the starting joins each walk came from. */
  roots: number[];
}

/** A metre over open ground is worth this many on a road. */
const OPEN_GROUND_COST = 1.8;

/** Dijkstra from every spot where the walk can join the roads. */
function reachFrom(starts: readonly Join[], { spots, links, edges }: Network): Reach {
  const costs = spots.map(() => Number.POSITIVE_INFINITY);
  const before = spots.map(() => -1);
  const roots = spots.map(() => 0);
  const open = new Set<number>();
  const offer = (node: number, cost: number, from: number, root: number) => {
    if (cost >= (costs[node] as number)) return;
    costs[node] = cost;
    before[node] = from;
    roots[node] = root;
    open.add(node);
  };
  starts.forEach((join, root) => {
    for (const node of edges[join.edge] ?? []) offer(node, join.gap * OPEN_GROUND_COST + distance(join.at, spots[node] as Spot), -1, root);
  });
  while (open.size) {
    // Only the edge of the search is open, a dozen junctions at a time, so no queue is needed.
    const node = [...open].reduce((best, other) => ((costs[other] as number) < (costs[best] as number) ? other : best));
    open.delete(node);
    for (const link of links[node] ?? []) offer(link.to, (costs[node] as number) + link.metres, node, roots[node] as number);
  }
  return { costs, before, roots };
}

export interface Trip {
  /** Metres on foot to a spot. Cheap, so a whole list of places can be asked at once. */
  metres: (to: Spot) => number;
  route: (to: Spot) => Route;
}

interface Plan {
  cost: number;
  /** Missing when the whole walk is over open ground. */
  start?: Join;
  end?: Join;
  /** The last junction, or -1 when start and end are on the same stretch of road. */
  last?: number;
}

function planWalk(from: Spot, to: Spot, starts: readonly Join[], reach: Reach, network: Network): Plan {
  const direct = distance(from, to);
  const isOpen = direct <= JOIN_METRES && isWalkable(from, to, network);
  const plans = joinsOf(to, network).flatMap((end): Plan[] => {
    const over = end.gap * OPEN_GROUND_COST;
    const byRoad = (network.edges[end.edge] ?? []).map((last) => ({
      cost: (reach.costs[last] as number) + distance(network.spots[last] as Spot, end.at) + over,
      start: starts[reach.roots[last] as number] as Join,
      end,
      last,
    }));
    const onOneRoad = starts
      .filter((start) => start.edge === end.edge)
      .map((start) => ({ cost: start.gap * OPEN_GROUND_COST + distance(start.at, end.at) + over, start, end, last: -1 }));
    return [...byRoad, ...onOneRoad];
  });
  return [...(isOpen ? [{ cost: direct * OPEN_GROUND_COST }] : []), ...plans].reduce((best, plan) => (plan.cost < best.cost ? plan : best));
}

/** Works out every walk from one spot in a single pass. */
export function walkFrom(from: Spot, network: Network = getCampus()): Trip {
  const starts = joinsOf(from, network);
  const reach = reachFrom(starts, network);
  return {
    metres: (to) => {
      const { cost, start, end } = planWalk(from, to, starts, reach, network);
      if (!start || !end) return distance(from, to);
      return cost - (start.gap + end.gap) * (OPEN_GROUND_COST - 1);
    },
    route: (to) => {
      const { start, end, last = -1 } = planWalk(from, to, starts, reach, network);
      const [first, final] = [
        { at: from, node: null },
        { at: to, node: null },
      ];
      if (!start || !end) return describe([first, final], { lead: distance(from, to), tail: 0 }, network);
      const nodes: Stop[] = [];
      for (let node = last; node >= 0; node = reach.before[node] as number) nodes.unshift({ at: network.spots[node] as Spot, node });
      const stops = [first, { at: start.at, node: null }, ...nodes, { at: end.at, node: null }, final];
      return describe(stops, { lead: start.gap, tail: end.gap }, network);
    },
  };
}

export const findRoute = (from: Spot, to: Spot): Route => walkFrom(from).route(to);

export const minutesFor = (metres: number): number => Math.max(1, Math.round(metres / WALK_METRES_PER_MINUTE));

const SAME_SPOT_METRES = 0.5;

/** A route that starts at a junction names it twice, once as the start and once as the junction. */
function withoutRepeats(stops: readonly Stop[]): Stop[] {
  const kept: Stop[] = [];
  for (const stop of stops) {
    const last = kept.at(-1);
    if (last && distance(last.at, stop.at) < SAME_SPOT_METRES) kept[kept.length - 1] = { at: last.at, node: last.node ?? stop.node };
    else kept.push(stop);
  }
  return kept;
}

/** Degrees clockwise from north. The map's second number grows to the south. */
export const headingFrom = (from: Spot, to: Spot): number => ((Math.atan2(to[0] - from[0], from[1] - to[1]) * 180) / Math.PI + 360) % 360;

/** How far to turn from one heading to another: left is below zero, right above. */
export const swing = (from: number, to: number): number => ((((to - from + 180) % 360) + 360) % 360) - 180;

export const lengths = (line: readonly Spot[]): number[] => {
  let total = 0;
  return line.map((spot, index) => {
    total += index ? distance(line[index - 1] as Spot, spot) : 0;
    return total;
  });
};

/** The spot a number of metres along a line. Before the start is the start, past the end is the end. */
export function spotAt(line: readonly Spot[], alongs: readonly number[], metres: number): Spot {
  const index = alongs.findIndex((along) => along >= metres);
  if (index < 0) return line.at(-1) as Spot;
  if (index === 0) return line[0] as Spot;
  const [a, b] = [line[index - 1] as Spot, line[index] as Spot];
  const [from, to] = [alongs[index - 1] as number, alongs[index] as number];
  const part = (metres - from) / (to - from);
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
}

/** Splits a line into what is behind someone and what is ahead. Both halves hold the spot they stand on. */
export function cutAt(line: readonly Spot[], metres: number): [Spot[], Spot[]] {
  const alongs = lengths(line);
  const here = spotAt(line, alongs, metres);
  return [
    [...line.filter((_, index) => (alongs[index] as number) < metres), here],
    [here, ...line.filter((_, index) => (alongs[index] as number) > metres)],
  ];
}

/** Bends are judged over this many metres each way, so a kink in the drawing is no turn. */
export const LOOK_METRES = 15;
const BACK_DEGREES = 150;
const TURN_DEGREES = 55;
const BEAR_DEGREES = 28;
/** Another road counts as a rival for "straight on" when it is about as straight as ours. */
const RIVAL_DEGREES = 50;
const RIVAL_MARGIN = 20;
const SAME_ROAD_DEGREES = 8;

/** What to say at a junction, or null where people walk straight on without thinking. */
export function turnFor(angle: number, others: readonly number[] = []): Turn | null {
  const size = Math.abs(angle);
  const side = angle < 0 ? "left" : "right";
  if (size > BACK_DEGREES) return "back";
  if (size > TURN_DEGREES) return side;
  const rivals = others.filter((other) => Math.abs(other) < RIVAL_DEGREES && Math.abs(other) <= size + RIVAL_MARGIN);
  if (rivals.length && rivals.every((other) => other > angle)) return "keep-left";
  if (rivals.length && rivals.every((other) => other < angle)) return "keep-right";
  return size > BEAR_DEGREES ? `bear-${side}` : null;
}

interface Bend {
  index: number;
  along: number;
  before: number;
  after: number;
  turn: Turn | null;
}

/** Ends shorter than this are a doorstep, not a walk of their own. */
const OFF_ROAD_METRES = 12;
/** Two turns this close are one movement: a staggered crossing is a single "straight on". */
const ONE_MOVE_METRES = 14;

function findBends(stops: readonly Stop[], alongs: readonly number[], ends: { lead: number; tail: number }, network: Network): Bend[] {
  const line = stops.map((stop) => stop.at);
  const bends = stops.slice(1, -1).flatMap(({ at, node }, i): Bend[] => {
    const index = i + 1;
    const along = alongs[index] as number;
    const links = node === null ? [] : (network.links[node] ?? []);
    const joinsRoad = index === 1 && ends.lead > OFF_ROAD_METRES;
    const leavesRoad = index === stops.length - 2 && ends.tail > OFF_ROAD_METRES;
    if (links.length < 3 && !joinsRoad && !leavesRoad) return [];
    const before = headingFrom(spotAt(line, alongs, along - LOOK_METRES), at);
    const after = headingFrom(at, spotAt(line, alongs, along + LOOK_METRES));
    const used = [headingFrom(at, line[index - 1] as Spot), headingFrom(at, line[index + 1] as Spot)];
    const others = links
      .map((link) => headingFrom(at, network.spots[link.to] as Spot))
      .filter((heading) => used.every((own) => Math.abs(swing(own, heading)) > SAME_ROAD_DEGREES))
      .map((heading) => swing(before, heading));
    return [{ index, along, before, after, turn: turnFor(swing(before, after), others) }];
  });
  return mergeBends(bends);
}

function mergeBends(bends: readonly Bend[]): Bend[] {
  const kept: Bend[] = [];
  for (const bend of bends) {
    if (!bend.turn) continue;
    const last = kept.at(-1);
    if (!last || bend.along - last.along > ONE_MOVE_METRES) {
      kept.push(bend);
      continue;
    }
    kept.pop();
    const turn = turnFor(swing(last.before, bend.after));
    if (turn) kept.push({ ...last, after: bend.after, turn });
  }
  return kept;
}

/** Buildings that make good landmarks but are not places people search for. */
const MORE_LANDMARKS = [
  "Production Engineering Department",
  "Department of Chemical Engineering",
  "Department of Bioengineering and Biotechnology",
  "Institute Guest House - II",
  "Hotel Management",
  "Tanzania Hostel",
  "VIP Guest House",
  "Inner Park",
];
const LANDMARKS: readonly { name: string; at: Spot }[] = [
  ...PLACES.map(({ name, at }) => ({ name, at })),
  ...CAMPUS.places.filter((place) => MORE_LANDMARKS.includes(place.name)).map(({ name, at }) => ({ name, at: at as unknown as Spot })),
];
const NEAR_METRES = 55;

/** Never the start or the end of the walk: "turn left by X" on the way to X says nothing. */
function nearestLandmark(at: Spot, ends: readonly Spot[]): string | null {
  const found = LANDMARKS.map((mark) => ({ ...mark, metres: distance(mark.at, at) }))
    .filter((mark) => mark.metres <= NEAR_METRES && ends.every((end) => distance(end, mark.at) > 5))
    .sort((a, b) => a.metres - b.metres);
  return found[0]?.name ?? null;
}

const FIRST_LOOK_METRES = 30;
/** The first landmark people will pass before they have to turn. */
function landmarkAhead(line: readonly Spot[], alongs: readonly number[], until: number): string | null {
  const ends = [line[0] as Spot, line.at(-1) as Spot];
  for (let along = FIRST_LOOK_METRES; along <= until; along += LOOK_METRES) {
    const name = nearestLandmark(spotAt(line, alongs, along), ends);
    if (name) return name;
  }
  return null;
}

const DOORSTEP_METRES = 4;

function describe(rawStops: readonly Stop[], ends: { lead: number; tail: number }, network: Network): Route {
  const stops = withoutRepeats(rawStops);
  const line = stops.map((stop) => stop.at);
  const alongs = lengths(line);
  const metres = alongs.at(-1) ?? 0;
  const [from, to] = [line[0] as Spot, line.at(-1) as Spot];
  const bends = findBends(stops, alongs, ends, network);
  const isOnDoorstep = ends.tail > DOORSTEP_METRES && ends.tail <= OFF_ROAD_METRES;
  const doorAlong = metres - ends.tail;
  const door = spotAt(line, alongs, doorAlong);
  const doorSwing = swing(headingFrom(spotAt(line, alongs, doorAlong - LOOK_METRES), door), headingFrom(door, to));

  const marks: Omit<Step, "metres">[] = [
    {
      turn: "start",
      at: from,
      along: 0,
      heading: headingFrom(from, spotAt(line, alongs, LOOK_METRES)),
      near: landmarkAhead(line, alongs, bends[0]?.along ?? metres),
      isOpenGround: ends.lead > OFF_ROAD_METRES,
    },
    ...bends.map(({ index, along, after, turn }) => {
      const at = line[index] as Spot;
      const isOpenGround = ends.tail > OFF_ROAD_METRES && along >= doorAlong - SAME_SPOT_METRES;
      return { turn: turn as Turn, at, along, heading: after, near: nearestLandmark(at, [from, to]), isOpenGround };
    }),
    {
      turn: isOnDoorstep ? (doorSwing < 0 ? "arrive-left" : "arrive-right") : "arrive",
      at: to,
      along: metres,
      heading: headingFrom(line.at(-2) ?? from, to),
      near: null,
      isOpenGround: false,
    },
  ];
  const steps = marks.map((mark, index) => ({
    ...mark,
    // Twice in a row the same landmark tells nobody which of the two turns is meant.
    near: mark.near === marks[index - 1]?.near ? null : mark.near,
    metres: (marks[index + 1]?.along ?? metres) - mark.along,
  }));
  return { line, metres, ...ends, steps };
}
