/* Turns SVG path data into rows of points, so that a drawing can be bent. */

export type Point = readonly [number, number];
export type Line = readonly Point[];

/** Longest gap between two points, in drawing units. Curves still look smooth at this size. */
const STEP = 3.5;
/** Halvings used to find where a line leaves an outline. */
const HALVINGS = 5;

const between = ([ax, ay]: Point, [bx, by]: Point, t: number): Point => [ax + (bx - ax) * t, ay + (by - ay) * t];

/** Any Bezier curve, by repeatedly taking the points part-way along its control lines. */
const onCurve = (controls: Line, t: number): Point => {
  const [first] = controls;
  if (!first) return [0, 0];
  if (controls.length === 1) return first;
  return onCurve(
    controls.slice(1).map((point, index) => between(controls[index] ?? point, point, t)),
    t,
  );
};

const lengthOf = (line: Line) => line.slice(1).reduce((sum, [x, y], index) => sum + Math.hypot(x - (line[index]?.[0] ?? x), y - (line[index]?.[1] ?? y)), 0);

/** The points after the start of a straight line or a curve. */
const sample = (controls: Line): Line => {
  const count = Math.max(1, Math.ceil(lengthOf(controls) / STEP));
  return Array.from({ length: count }, (_, index) => onCurve(controls, (index + 1) / count));
};

/** How many numbers each command takes. */
const TAKES: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, Z: 0 };

interface Command {
  name: string;
  isRelative: boolean;
  numbers: readonly number[];
}

function read(d: string): Command[] {
  return [...d.matchAll(/([a-z])([^a-z]*)/gi)].flatMap(([, letter = "", rest = ""]) => {
    const name = letter.toUpperCase();
    const takes = TAKES[name];
    if (takes === undefined) throw new Error(`Path command ${letter} is not supported`);
    const numbers = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    const times = takes ? numbers.length / takes : 1;
    return Array.from({ length: times }, (_, index) => ({
      // More pairs after a move are lines.
      name: name === "M" && index > 0 ? "L" : name,
      isRelative: letter !== name,
      numbers: numbers.slice(index * takes, (index + 1) * takes),
    }));
  });
}

/** Where the command goes: its control points and end point, in absolute coordinates. */
function targets({ name, isRelative, numbers }: Command, [x, y]: Point): Line {
  const [ox, oy] = isRelative ? [x, y] : [0, 0];
  const [first = 0] = numbers;
  if (name === "H") return [[ox + first, y]];
  if (name === "V") return [[x, oy + first]];
  return Array.from({ length: numbers.length / 2 }, (_, index) => [ox + (numbers[index * 2] ?? 0), oy + (numbers[index * 2 + 1] ?? 0)] as const);
}

const SMOOTH: Record<string, string> = { S: "C", T: "Q" };

/** One row of points for each stroke in the path. */
export function trace(d: string): Line[] {
  const strokes: Point[][] = [];
  let at: Point = [0, 0];
  let lastControl: Point = at;
  let lastCurve = "";
  for (const command of read(d)) {
    const stroke = strokes.at(-1);
    if (command.name === "Z") {
      const start = stroke?.[0];
      if (stroke && start) stroke.push(...sample([at, start]));
      at = start ?? at;
      continue;
    }
    const goes = targets(command, at);
    const end = goes.at(-1) ?? at;
    if (command.name === "M") {
      strokes.push([end]);
    } else {
      const curve = SMOOTH[command.name];
      // A smooth curve leaves in the direction the last one arrived.
      const mirrored: Point = curve === lastCurve ? [at[0] * 2 - lastControl[0], at[1] * 2 - lastControl[1]] : at;
      const controls = curve ? [at, mirrored, ...goes] : [at, ...goes];
      stroke?.push(...sample(controls));
      lastControl = controls.at(-2) ?? at;
    }
    lastCurve = SMOOTH[command.name] ?? command.name;
    at = end;
  }
  return strokes;
}

/** Counts how many edges lie to the right of the point. This runs a million times, so it is a plain loop. */
export function isInside([x, y]: Point, outline: Line): boolean {
  let inside = false;
  let [ax, ay] = outline.at(-1) ?? [0, 0];
  for (const [bx, by] of outline) {
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    ax = bx;
    ay = by;
  }
  return inside;
}

/** The point on the outline between one end inside it and one outside. */
const edge = (inner: Point, outer: Point, outline: Line, halvings = HALVINGS): Point => {
  if (!halvings) return inner;
  const middle = between(inner, outer, 0.5);
  return isInside(middle, outline) ? edge(middle, outer, outline, halvings - 1) : edge(inner, middle, outline, halvings - 1);
};

/** The parts of a line that lie inside an outline. */
export function trim(line: Line, outline: Line): Line[] {
  const kept: Point[][] = [];
  let before: Point | undefined;
  let wasInside = false;
  for (const point of line) {
    const inside = isInside(point, outline);
    if (inside && !wasInside) kept.push(before ? [edge(point, before, outline), point] : [point]);
    else if (inside) kept.at(-1)?.push(point);
    else if (wasInside && before) kept.at(-1)?.push(edge(before, point, outline));
    before = point;
    wasInside = inside;
  }
  return kept;
}
