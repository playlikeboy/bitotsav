import { type FestSettings, gateDayStart, pushSchema } from "@bitotsav/shared";
import { Hono } from "hono";
import { liveHub } from "../do/live.ts";
import type { AppEnv, Env } from "../env.ts";
import { cached } from "../lib/cache.ts";
import { hmac } from "../lib/crypto.ts";
import { ApiError, ok, readBody, withoutInternal } from "../lib/http.ts";
import { isPushEndpoint, vapidPublicKey } from "../lib/push.ts";
import { listAnnouncements, listEvents } from "../lib/rows.ts";
import { limitSockets, limitWrites, requireRole } from "../lib/session.ts";
import { getSettings } from "../lib/settings.ts";

export type CrowdLevel = "quiet" | "busy" | "full";
const BUSY_RATIO = 0.6;
const FULL_RATIO = 0.95;
const WALL_SIZE = 240;
const SEED_LENGTH = 12;
const WALL_KEPT_MS = 10_000;
const MAX_PHONES_ALERTED = 5;

async function crowdLevel(env: Env, settings: FestSettings): Promise<CrowdLevel> {
  const row = await env.DB.prepare("SELECT COUNT(*) AS inside FROM presence WHERE zone = 'arena' AND inside = 1 AND changed_at >= ?")
    .bind(gateDayStart(Date.now()))
    .first<{ inside: number }>();
  const ratio = (row?.inside ?? 0) / Math.max(1, settings.arenaCapacity);
  if (ratio >= FULL_RATIO) return "full";
  return ratio >= BUSY_RATIO ? "busy" : "quiet";
}

/** A creature is drawn from this seed. It cannot be traced back to a person. */
export const creatureSeed = async (env: Env, userId: string) => (await hmac(env, "creature", userId)).slice(0, SEED_LENGTH);

async function loadNow(env: Env) {
  const settings = await getSettings(env);
  const { helpEmail, editionName, startDate, days, passesOpen } = settings;
  return {
    settings: { helpEmail, editionName, startDate, days, passesOpen },
    arena: await crowdLevel(env, settings),
    announcements: await listAnnouncements(env),
  };
}

async function loadLeaderboard(env: Env) {
  const [squads, winners] = await env.DB.batch([
    env.DB.prepare(
      `SELECT s.id, s.name, SUM(r.points) AS points, SUM(r.position = 1) AS wins
       FROM results r JOIN squads s ON s.id = r.squad_id
       GROUP BY s.id ORDER BY points DESC, wins DESC, s.name LIMIT 50`,
    ),
    env.DB.prepare(
      `SELECT r.event_id AS eventId, r.position, s.name AS squad, r.points
       FROM results r JOIN squads s ON s.id = r.squad_id ORDER BY r.event_id, r.position`,
    ),
  ]);
  return { squads: squads?.results ?? [], results: winners?.results ?? [] };
}

/** Everyone who has told us their name joins. Day visitors have no pass and belong here too. */
async function loadWall(env: Env) {
  const [newest, total] = await env.DB.batch<{ id: string; stamps: number; total: number }>([
    env.DB.prepare(
      `SELECT u.id, (SELECT COUNT(*) FROM stamps s WHERE s.user_id = u.id) AS stamps
       FROM users u WHERE u.name IS NOT NULL ORDER BY u.created_at DESC LIMIT ?`,
    ).bind(WALL_SIZE),
    env.DB.prepare("SELECT COUNT(*) AS total FROM users WHERE name IS NOT NULL"),
  ]);
  const creatures = await Promise.all((newest?.results ?? []).map(async (row) => ({ seed: await creatureSeed(env, row.id), stamps: row.stamps })));
  return { creatures, total: total?.results[0]?.total ?? 0 };
}

export const publicRoutes = new Hono<AppEnv>()
  .get("/health", async (c) => {
    await c.env.DB.prepare("SELECT 1").first();
    return ok(c, { up: true });
  })
  .get("/now", async (c) =>
    ok(c, {
      ...(await cached(c, "now", () => loadNow(c.env))),
      serverTime: Date.now(),
      turnstileKey: c.env.TURNSTILE_SITE_KEY,
      pushKey: vapidPublicKey(c.env),
    }),
  )
  .get("/events", async (c) => ok(c, await cached(c, "events", () => listEvents(c.env))))
  .get("/leaderboard", async (c) => ok(c, await cached(c, "leaderboard", () => loadLeaderboard(c.env))))
  .get("/wall", async (c) => ok(c, await cached(c, "wall", () => loadWall(c.env), WALL_KEPT_MS)))
  .get("/live", async (c) => {
    await limitSockets(c);
    return liveHub(c.env).fetch(new Request(c.req.raw, { headers: withoutInternal(c.req.raw.headers) }));
  })
  .post("/push", requireRole("attendee"), limitWrites, async (c) => {
    const { endpoint } = await readBody(c, pushSchema);
    if (!isPushEndpoint(endpoint)) throw new ApiError(422, "bad_endpoint", "This browser's push service is not supported.");
    const userId = c.get("user").id;
    await c.env.DB.batch([
      c.env.DB.prepare("INSERT INTO push_subscriptions (endpoint, user_id) VALUES (?, ?) ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id").bind(
        endpoint,
        userId,
      ),
      c.env.DB.prepare(
        "DELETE FROM push_subscriptions WHERE user_id = ?1 AND id NOT IN (SELECT id FROM push_subscriptions WHERE user_id = ?1 ORDER BY id DESC LIMIT ?2)",
      ).bind(userId, MAX_PHONES_ALERTED),
    ]);
    return ok(c, { subscribed: true });
  })
  .delete("/push", requireRole("attendee"), limitWrites, async (c) => {
    const { endpoint } = await readBody(c, pushSchema);
    await c.env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(endpoint).run();
    return ok(c, { subscribed: false });
  });
