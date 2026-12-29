import { toGps } from "./campus.ts";
import type { Route, Spot, Step, Turn } from "./route.ts";
import type { Walk } from "./walk.ts";

/* Puts a route into words, for the list of steps, the banner and the voice. */

const KILOMETRE = 1000;
/** Phones are not sure to the metre, so nobody is told 63 m. */
const roundMetres = (metres: number): number => Math.max(10, Math.round(metres / 10) * 10);

export const metresText = (metres: number): string => (roundMetres(metres) < KILOMETRE ? `${roundMetres(metres)} m` : `${(metres / KILOMETRE).toFixed(1)} km`);
const metresSpoken = (metres: number): string => (roundMetres(metres) < KILOMETRE ? `${roundMetres(metres)} metres` : `${(metres / KILOMETRE).toFixed(1)} kilometres`);

const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"] as const;
export const compassFor = (heading: number): string => COMPASS[Math.round(heading / 45) % COMPASS.length] as string;

const TURN_WORDS: Record<Exclude<Turn, "start" | "arrive" | "arrive-left" | "arrive-right">, string> = {
  left: "Turn left",
  right: "Turn right",
  "bear-left": "Bear left",
  "bear-right": "Bear right",
  "keep-left": "Keep left",
  "keep-right": "Keep right",
  back: "Turn round",
};

const startText = ({ isOpenGround, near, heading }: Step): string => {
  if (isOpenGround) return "Walk out to the road";
  return near ? `Head for ${near}` : `Head ${compassFor(heading)}`;
};

/** One step in words. `place` is where the walk ends. */
export function stepText({ steps }: Route, index: number, place: string): string {
  const step = steps[index] as Step;
  if (step.turn === "start") return startText(step);
  if (step.turn === "arrive") return `You reach ${place}`;
  if (step.turn === "arrive-left" || step.turn === "arrive-right") return `${place} is on your ${step.turn === "arrive-left" ? "left" : "right"}`;
  const isOntoRoad = steps[index - 1]?.isOpenGround === true;
  const where = `${isOntoRoad ? " onto the road" : ""}${step.near ? ` by ${step.near}` : ""}`;
  return `${TURN_WORDS[step.turn]}${step.isOpenGround ? " off the road" : ""}${where}`;
}

export interface Cue {
  /** Changes only when there is something new to say. */
  key: string;
  turn: Turn;
  metres: number;
  text: string;
  /** What comes after that. */
  after: string | null;
  spoken: string;
}

/** While people are still at the start they need to know which way to set off, not the turn after it. */
const STARTING_METRES = 10;
const LONG_ENOUGH_TO_SAY = 25;
const CLOSE_METRES = 25;

/** Fits a step into the middle of a sentence. Steps that begin with the name of a place keep their capital. */
const midSentence = (text: string, turn: Turn): string => (turn === "arrive-left" || turn === "arrive-right" ? text : `${text[0]?.toLowerCase()}${text.slice(1)}`);

export function cueFor({ route, progress, reroutes }: Walk, place: string): Cue {
  const first = route.steps[0] as Step;
  const isStarting = progress.along < STARTING_METRES && first.metres > LONG_ENOUGH_TO_SAY;
  const index = isStarting ? 0 : progress.next;
  const { turn } = route.steps[index] as Step;
  const following = route.steps[index + 1];
  const text = stepText(route, index, place);
  const after = following ? midSentence(stepText(route, index + 1, place), following.turn) : null;
  const metres = isStarting ? first.metres - progress.along : progress.toNext;
  const isClose = !isStarting && metres <= CLOSE_METRES;

  const sentences = () => {
    if (isStarting) return `${text}. In ${metresSpoken(metres)}, ${after}.`;
    if (!isClose) return `In ${metresSpoken(metres)}, ${midSentence(text, turn)}.`;
    return turn.startsWith("arrive") ? `${text}.` : `Now ${midSentence(text, turn)}.`;
  };
  const isNewRoute = reroutes > 0 && progress.along < STARTING_METRES;
  return {
    key: `${reroutes}:${index}:${isClose}`,
    turn,
    metres,
    text,
    after,
    spoken: `${isNewRoute ? "New route. " : ""}${sentences()}`,
  };
}

const FAR_ON_FOOT = 3000;

/** Hands a place to Google Maps. Only the place is in the link, never where the phone is. */
export function googleMapsUrl(place: Spot, metresAway: number): string {
  const { lat, lon } = toGps(place);
  const params = new URLSearchParams({ api: "1", destination: `${lat.toFixed(6)},${lon.toFixed(6)}`, travelmode: metresAway > FAR_ON_FOOT ? "driving" : "walking" });
  return `https://www.google.com/maps/dir/?${params}`;
}
