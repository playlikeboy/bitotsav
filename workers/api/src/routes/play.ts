import { cluesFor, GAME_BOARDS, guessSchema, istDay, scoreGuess, stampSchema } from "@bitotsav/shared";
import { Hono } from "hono";
import { dholRoom } from "../do/dhol.ts";
import type { AppEnv } from "../env.ts";
import { appearanceOf, gameBoard } from "../lib/boards.ts";
import { readStampCode } from "../lib/crypto.ts";
import { ApiError, ok, readBody, withoutInternal } from "../lib/http.ts";
import { currentUser, limitSockets, limitWrites, requireRole } from "../lib/session.ts";

/** Where the printed stamp codes go. */
export const STAMP_PLACES = ["shorbagh-1", "gp-birla", "lh-1-2", "ncc-ground", "music-room", "fine-arts", "hot-n-cold", "upper-lawn"] as const;

const XP_DIVISOR = 10;

export const playRoutes = new Hono<AppEnv>()
  .get("/where", async (c) => {
    const now = Date.now();
    const user = await currentUser(c);
    const mine = user
      ? await c.env.DB.prepare("SELECT points FROM scores WHERE user_id = ? AND game = 'where' AND day = ?").bind(user.id, istDay(now)).first<{ points: number }>()
      : null;
    return ok(c, {
      day: istDay(now),
      clues: cluesFor(now).map(({ id, text }) => ({ id, text })),
      played: mine?.points ?? null,
    });
  })
  .get("/boards/:game", async (c) => {
    const game = GAME_BOARDS.find((id) => id === c.req.param("game"));
    if (!game) throw new ApiError(404, "no_board", "There is no such board.");
    return ok(c, await gameBoard(c, game, c.req.query("span") === "today" ? "today" : "fest", await currentUser(c)));
  })
  .get("/dhol", async (c) => {
    if (c.req.header("Upgrade") !== "websocket") throw new ApiError(426, "socket_only", "Open this from the game.");
    await limitSockets(c);
    const isWatching = c.req.query("watch") === "1";
    const user = isWatching ? null : await currentUser(c);
    if (!isWatching && !user) throw new ApiError(401, "signed_out", "Sign in to play.");
    // Header values are plain ASCII, and names are not.
    const player = user && { "X-User": user.id, "X-Who": encodeURIComponent(JSON.stringify(await appearanceOf(c.env, user))) };
    return dholRoom(c.env).fetch(new Request(c.req.raw, { headers: withoutInternal(c.req.raw.headers, player ?? {}) }));
  })
  .use(requireRole("attendee"), limitWrites)
  .post("/where", async (c) => {
    const { guesses } = await readBody(c, guessSchema);
    const now = Date.now();
    const clues = cluesFor(now);
    if (guesses.length !== clues.length || !clues.every((clue) => guesses.some((guess) => guess.clueId === clue.id))) {
      throw new ApiError(422, "incomplete", "Place a pin for every clue. New clues arrive at midnight.");
    }
    const scored = clues.map((clue) => scoreGuess(clue, guesses.find((guess) => guess.clueId === clue.id)?.at as [number, number]));
    const total = scored.reduce((sum, result) => sum + result.points, 0);
    const { meta } = await c.env.DB.prepare("INSERT INTO scores (user_id, game, day, points, xp) VALUES (?, 'where', ?, ?, ?) ON CONFLICT DO NOTHING")
      .bind(c.get("user").id, istDay(now), total, Math.round(total / XP_DIVISOR))
      .run();
    if (!meta.changes) throw new ApiError(409, "played", "You have played today. New clues arrive at midnight.");
    return ok(c, { results: scored, total });
  })
  .get("/stamps", async (c) => {
    const { results } = await c.env.DB.prepare("SELECT place_id, at FROM stamps WHERE user_id = ?").bind(c.get("user").id).all<{ place_id: string; at: number }>();
    return ok(c, { places: STAMP_PLACES, collected: Object.fromEntries(results.map((row) => [row.place_id, row.at])) });
  })
  .post("/stamps", async (c) => {
    const { code } = await readBody(c, stampSchema);
    const placeId = await readStampCode(c.env, code);
    if (!placeId) throw new ApiError(404, "bad_stamp", "That is not a real stamp.");
    const { meta } = await c.env.DB.prepare("INSERT INTO stamps (user_id, place_id, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
      .bind(c.get("user").id, placeId, Date.now())
      .run();
    return ok(c, { placeId, isNew: meta.changes > 0 });
  });
