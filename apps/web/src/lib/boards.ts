import type { BoardRow, BoardSpan, GameBoardId } from "@bitotsav/shared";

export const boardPath = (game: GameBoardId, span: BoardSpan): string => `/play/boards/${game}?span=${span}`;

interface BoardWords {
  /** On a tab. */
  label: string;
  /** Above the list on the game's own page. */
  heading: string;
  rule: string;
  unit: (score: number) => string;
  /** Where to go and score, for an empty board. */
  playAt: string;
  hasToday: boolean;
}

const plural = (one: string, many: string) => (count: number) => (count === 1 ? one : many);

export const BOARD_WORDS: Record<GameBoardId, BoardWords> = {
  all: {
    label: "All games",
    heading: "Most XP",
    rule: "XP from Dhol battles, Where in BIT? and the stamp trail, added up.",
    unit: () => "XP",
    playAt: "/play",
    hasToday: true,
  },
  dhol: {
    label: "Dhol battle",
    heading: "Best drummers",
    rule: "Win, and you get a point for every rival who really drummed. Ties go to whoever drummed faster in their best battle.",
    unit: plural("point", "points"),
    playAt: "/play/dhol",
    hasToday: true,
  },
  where: {
    label: "Where in BIT?",
    heading: "Best pins",
    rule: "Up to 500 points a day for pins close to the right place.",
    unit: plural("point", "points"),
    playAt: "/play/where",
    hasToday: true,
  },
  stamps: {
    label: "Stamp trail",
    heading: "First on the trail",
    rule: "Everyone can find all the stamps, so ties go to whoever got there first.",
    unit: plural("stamp", "stamps"),
    playAt: "/play/stamps",
    hasToday: false,
  },
};

const ordinalRules = new Intl.PluralRules("en", { type: "ordinal" });
const ENDINGS: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "st", two: "nd", few: "rd" };
/** 2 to "2nd". */
export const ordinal = (place: number): string => `${place}${ENDINGS[ordinalRules.select(place)] ?? "th"}`;

/** How much of the leader's score this row has, for the length of its bar. */
export const shareOf = (row: Pick<BoardRow, "score">, leader: Pick<BoardRow, "score"> | undefined): number =>
  leader && leader.score > 0 ? Math.min(1, row.score / leader.score) : 0;
