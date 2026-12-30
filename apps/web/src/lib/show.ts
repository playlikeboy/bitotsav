/*
 * Every event page is a gig. This picks the cast and the paint from the event itself, so that the same
 * event always looks the same. Nothing here draws, so it can be checked in a test.
 */
import { eventMinutes, type FestEvent } from "@bitotsav/shared";
import { drawCreature, type Species, seeded } from "../art/creatures.ts";

/** A fish cannot hold a microphone. */
const ON_LEGS: readonly Species[] = ["elephant", "peacock", "bull", "deer", "tortoise"];
const LARGEST_BAND = 6;
/** On a phone there is room for four. */
const BAND_ON_A_PHONE = 4;
const CROWD = 17;
/** The gate starts checking passes for the shows after this. */
const DAY_ENDS_MINUTES = 18 * 60;

export type Paint = "haldi" | "palash" | "cream";

export interface Player {
  seed: string;
  species: Species;
  /** The drawing faces the wrong way and has to be mirrored to look at the middle. */
  isFlipped: boolean;
  /** Stays in the wings on a narrow screen. */
  isExtra: boolean;
}

export interface Show {
  paint: Paint;
  band: readonly Player[];
  crowd: readonly Player[];
}

const PAINTS: Readonly<Record<string, Paint>> = { Flagship: "haldi", Formal: "palash" };

/** Neighbours in the list never get the same animal. The left half looks right, and the right half looks left. */
function cast(seed: string, size: number, roomFor = size): Player[] {
  const first = Math.floor(seeded(seed)() * ON_LEGS.length);
  const wings = Math.max(0, Math.ceil((size - roomFor) / 2));
  return Array.from({ length: size }, (_, index) => {
    const player = { seed: `${seed}-${index}`, species: ON_LEGS[(first + index) % ON_LEGS.length] as Species };
    const shouldFaceLeft = index >= size / 2;
    return {
      ...player,
      isFlipped: drawCreature(player.seed, 0, player.species).facesLeft !== shouldFaceLeft,
      isExtra: index < wings || index >= size - wings,
    };
  });
}

/** One animal on stage for each person in a full team. */
export const showOf = ({ id, category, teamMax }: Pick<FestEvent, "id" | "category" | "teamMax">): Show => ({
  paint: PAINTS[category] ?? "cream",
  band: cast(id, Math.min(LARGEST_BAND, Math.max(1, teamMax)), BAND_ON_A_PHONE),
  crowd: cast(`${id}-crowd`, CROWD),
});

/** How long the longest word of a name is. The name on the screen is as large as that word allows. */
export const longestWord = (name: string): number => Math.max(...name.split(/\s+/).map((word) => word.length));

/** Day events are open to everyone. */
export const isDayEvent = (event: Pick<FestEvent, "startsAt" | "endsAt">): boolean => eventMinutes(event)[1] <= DAY_ENDS_MINUTES;

/** The rest of that day, in the order it happens. */
export const alsoOn = (event: Pick<FestEvent, "id" | "day">, events: readonly FestEvent[]): FestEvent[] =>
  events.filter((other) => other.day === event.day && other.id !== event.id && other.status !== "cancelled").toSorted((a, b) => eventMinutes(a)[0] - eventMinutes(b)[0]);
