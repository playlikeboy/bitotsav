import { distance, findPlace } from "./campus.ts";
import type { Appearance } from "./names.ts";

export interface Clue {
  id: string;
  text: string;
  placeId: string;
}

/** Answers stay on the server. The browser is sent `publicClues` only. */
export const CLUES: readonly Clue[] = [
  { id: "c01", text: "The Birla name is over the door and the biggest stage on campus is inside.", placeId: "gp-birla" },
  { id: "c02", text: "Cadets drill here by day. Here chess has been played with people as pieces.", placeId: "ncc-ground" },
  { id: "c03", text: "Amps, cables and a drum kit that never rests. Dhwani lives here.", placeId: "music-room" },
  { id: "c04", text: "Paint on the floor, newspaper gowns in the making.", placeId: "fine-arts" },
  { id: "c05", text: "Two halls, one roof, the lowest numbers.", placeId: "lh-1-2" },
  { id: "c06", text: "Halls three and four. Count your way there.", placeId: "lh-3-4" },
  { id: "c07", text: "Half its name burns, half its name freezes. Good for a snack either way.", placeId: "hot-n-cold" },
  { id: "c08", text: "The grass on the higher side of campus.", placeId: "upper-lawn" },
  { id: "c09", text: "The other lawn. Walk downhill.", placeId: "lower-lawn" },
  { id: "c10", text: "A racing car is welded together here. Not the off-road one.", placeId: "firebolt" },
  { id: "c11", text: "Sanskrit for creation. This team builds its machines here.", placeId: "srijan" },
  { id: "c12", text: "Far south-east corner. Targets, not selfies.", placeId: "shooting-range" },
  { id: "c13", text: "Bells in the morning, on the quiet eastern edge.", placeId: "shiv-mandir" },
  { id: "c14", text: "Shuttlecocks, a roof, and the far north of campus.", placeId: "badminton" },
  { id: "c15", text: "Named like a camera brand, played on like a football ground.", placeId: "fujiya" },
  { id: "c16", text: "The assignment is due in ten minutes and the printer is here.", placeId: "ms-xerox" },
  { id: "c17", text: "'Our own kitchen', in Hindi.", placeId: "apni-rasoi" },
  { id: "c18", text: "The goddess of wealth runs a canteen.", placeId: "laxmi" },
  { id: "c19", text: "Up north, past everything, for a late paratha.", placeId: "sharma-dhaba" },
  { id: "c20", text: "The open-air stage whose name ends in one.", placeId: "shorbagh-1" },
];

export const CLUES_PER_DAY = 5;
const BULLSEYE_METRES = 30;
const FALLOFF_METRES = 180;
const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 19_800_000;

export const istDay = (nowMs: number) => new Date(nowMs + IST_OFFSET_MS).toISOString().slice(0, 10);

const GATE_RESET_HOUR = 5;
/**
 * When the current gate day began: 5 am in India. Night shows end before it. Anyone who left
 * without being scanned out counts as outside again from then on.
 */
export function gateDayStart(nowMs: number): number {
  const shift = IST_OFFSET_MS - GATE_RESET_HOUR * 3_600_000;
  return Math.floor((nowMs + shift) / DAY_MS) * DAY_MS - shift;
}

/** Walks the whole list before repeating, five a day. */
export function cluesFor(nowMs: number): Clue[] {
  const dayNumber = Math.floor((nowMs + IST_OFFSET_MS) / DAY_MS);
  const start = (dayNumber * CLUES_PER_DAY) % CLUES.length;
  return Array.from({ length: CLUES_PER_DAY }, (_, i) => CLUES[(start + i) % CLUES.length] as Clue);
}

export function scoreGuess(clue: Clue, guess: readonly [number, number]) {
  const answer = findPlace(clue.placeId);
  if (!answer) throw new Error(`Clue ${clue.id} points at an unknown place`);
  const metres = Math.round(distance(answer.at, guess));
  const points = metres <= BULLSEYE_METRES ? 100 : Math.round(100 * Math.exp(-(metres - BULLSEYE_METRES) / FALLOFF_METRES));
  return { clueId: clue.id, metres, points, answer: { name: answer.name, at: answer.at } };
}

export const DHOL_SIDES = ["haldi", "geru"] as const;
export type DholSide = (typeof DHOL_SIDES)[number];
export type DholPhase = "waiting" | "lobby" | "play" | "result";

export const DHOL = {
  lobbyMs: 8_000,
  playMs: 20_000,
  resultMs: 7_000,
  tickMs: 200,
  /** Fast two-thumb drumming is about 14 taps a second. Anything above is dropped. */
  maxTapsPerSecond: 14,
  burst: 8,
  winXp: 10,
} as const;

export interface DholState {
  type: "state";
  phase: DholPhase;
  /** Server clock, ms, when this phase ends. */
  endsAt: number;
  now: number;
  /** -1 is all haldi, 1 is all geru. */
  rope: number;
  players: Record<DholSide, number>;
  taps: Record<DholSide, number>;
  winner: DholSide | "draw" | null;
}

export interface Drummer extends Appearance {
  taps: number;
}
/** The fastest hands on each side, best first. */
export interface DholTop {
  type: "top";
  top: Record<DholSide, Drummer[]>;
}
/** Sent only to the person it is about, when a battle ends. */
export interface DholResult {
  type: "result";
  taps: number;
  /** Among everyone who drummed, on both sides. */
  place: number;
  drummers: number;
  /** Board points: one for each rival who drummed and lost. */
  points: number;
}

export type DholServerMessage = DholState | DholTop | DholResult | { type: "you"; side: DholSide };

/** Taps per player, so the bigger side has no advantage. */
export function ropePosition(taps: Record<DholSide, number>, players: Record<DholSide, number>): number {
  const haldi = taps.haldi / Math.max(1, players.haldi);
  const geru = taps.geru / Math.max(1, players.geru);
  return haldi + geru === 0 ? 0 : (geru - haldi) / (geru + haldi);
}
