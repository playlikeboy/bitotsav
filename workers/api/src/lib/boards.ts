import { type Appearance, type BoardRow, type BoardSpan, type GameBoard, type GameBoardId, istDay, type Player, rank, type Standing, shownAs } from "@bitotsav/shared";
import type { AppContext, Env, UserRow } from "../env.ts";
import { cached } from "./cache.ts";
import { STAMP_XP } from "./rows.ts";

const ROWS_SHOWN = 50;
/** Reading every score of the fest is the slow part, so each Worker instance keeps it for a moment. */
const KEPT_MS = 15_000;

/** Holds user ids, so it stays inside the Worker. Only `BoardRow` goes out. */
interface Entry extends Standing {
  userId: string;
}
interface Ranking {
  entries: Entry[];
  names: Map<string, Appearance>;
}

/**
 * `?1` is the day in India, or null for the whole fest. With `isOne`, `?2` names one person. That is
 * a separate query, because only a plain `user_id = ?2` lets the database go straight to their rows.
 */
function scoresSql(game: GameBoardId, isOne: boolean): string {
  const one = isOne ? "user_id = ?2 AND " : "";
  const inScores = `${one}(?1 IS NULL OR day = ?1)`;
  const inStamps = `${one}(?1 IS NULL OR date(at / 1000, 'unixepoch', '+330 minutes') = ?1)`;
  const totals: Record<GameBoardId, string> = {
    where: `SELECT user_id AS userId, SUM(points) AS score, 0 AS tieBreak FROM scores WHERE game = 'where' AND ${inScores} GROUP BY user_id`,
    dhol: `SELECT user_id AS userId, SUM(CASE game WHEN 'dhol' THEN points ELSE 0 END) AS score, MAX(CASE game WHEN 'dhol-best' THEN points ELSE 0 END) AS tieBreak
           FROM scores WHERE game IN ('dhol', 'dhol-best') AND ${inScores} GROUP BY user_id`,
    // The first person to reach a count is ahead of the next one, so an earlier last stamp ranks higher.
    stamps: `SELECT user_id AS userId, COUNT(*) AS score, -MAX(at) AS tieBreak FROM stamps WHERE ${inStamps} GROUP BY user_id`,
    all: `SELECT user_id AS userId, SUM(xp) AS score, 0 AS tieBreak FROM (
            SELECT user_id, xp FROM scores WHERE ${inScores}
            UNION ALL SELECT user_id, ${STAMP_XP} FROM stamps WHERE ${inStamps}
          ) GROUP BY user_id`,
  };
  return `SELECT * FROM (${totals[game]}) WHERE score > 0`;
}

const loadEntries = async (env: Env, game: GameBoardId, day: string | null): Promise<Entry[]> =>
  (await env.DB.prepare(scoresSql(game, false)).bind(day).all<Entry>()).results;

const loadOwnEntry = (env: Env, game: GameBoardId, day: string | null, userId: string): Promise<Entry | null> =>
  env.DB.prepare(scoresSql(game, true)).bind(day, userId).first<Entry>();

const PLAYER = `SELECT u.id, u.name, u.college, u.shown, s.name AS squad
  FROM users u LEFT JOIN squad_members m ON m.user_id = u.id LEFT JOIN squads s ON s.id = m.squad_id`;

/** Reads the choice every time, so changing it also changes how old scores are shown. */
async function namesOf(env: Env, userIds: readonly string[]): Promise<Map<string, Appearance>> {
  const { results } = await env.DB.prepare(`${PLAYER} WHERE u.id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(userIds)).all<Player & { id: string }>();
  return new Map(results.map((row) => [row.id, shownAs(row)]));
}

export async function appearanceOf(env: Env, user: Pick<UserRow, "id">): Promise<Appearance> {
  return (await namesOf(env, [user.id])).get(user.id) ?? shownAs({ name: null, college: null, squad: null, shown: "short" });
}

async function loadRanking(env: Env, game: GameBoardId, day: string | null): Promise<Ranking> {
  const entries = rank(await loadEntries(env, game, day));
  // One more than is shown: the reader's own row can move and let the next person in.
  const names = await namesOf(
    env,
    entries.slice(0, ROWS_SHOWN + 1).map((entry) => entry.userId),
  );
  return { entries, names };
}

/** The top of one game. Your own row is always read fresh, so a score shows up as soon as it is made. */
export async function gameBoard(c: AppContext, game: GameBoardId, span: BoardSpan, user: UserRow | null): Promise<GameBoard> {
  const day = span === "today" ? istDay(Date.now()) : null;
  const { entries, names } = await cached(c, `board/${game}/${day ?? "fest"}`, () => loadRanking(c.env, game, day), KEPT_MS);
  const own = user && (await loadOwnEntry(c.env, game, day, user.id));
  const myName = user && own ? await appearanceOf(c.env, user) : undefined;
  const ranked = rank(user ? [...entries.filter((entry) => entry.userId !== user.id), ...(own ? [own] : [])] : entries);

  const toRow = (entry: Entry & { place: number }): BoardRow[] => {
    const isYou = entry.userId === user?.id;
    const who = isYou ? myName : names.get(entry.userId);
    // Without a name the account was deleted a moment ago.
    if (!who) return [];
    return [{ ...who, place: entry.place, score: entry.score, best: game === "dhol" ? entry.tieBreak : null, isYou }];
  };
  return {
    rows: ranked.slice(0, ROWS_SHOWN).flatMap(toRow),
    you: ranked.filter((entry) => entry.userId === user?.id).flatMap(toRow)[0] ?? null,
    players: ranked.length,
  };
}
