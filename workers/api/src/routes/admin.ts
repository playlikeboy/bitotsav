import {
  announcementSchema,
  eventPatchSchema,
  type FestEvent,
  findPlace,
  passPatchSchema,
  personPatchSchema,
  resultsSchema,
  rosterSchema,
  settingsSchema,
} from "@bitotsav/shared";
import { Hono } from "hono";
import { liveHub } from "../do/live.ts";
import type { AppEnv, UserRow } from "../env.ts";
import { forgetCached } from "../lib/cache.ts";
import { hmac, stampCode } from "../lib/crypto.ts";
import { newBand } from "../lib/gate.ts";
import { ApiError, ok, param, readBody } from "../lib/http.ts";
import { audit, findEvent } from "../lib/rows.ts";
import { requireRole, roleOf } from "../lib/session.ts";
import { getSettings, saveSettings } from "../lib/settings.ts";
import { promoteWaitlist } from "../lib/waitlist.ts";
import { STAMP_PLACES } from "./play.ts";

const PAGE = 50;
const MAX_BANDS = 200;
const DEFAULT_BANDS = 24;

const EVENT_COLUMNS: Partial<Record<keyof FestEvent, string>> = {
  name: "name",
  about: "about",
  venue: "venue",
  placeId: "place_id",
  day: "day",
  startsAt: "starts_at",
  endsAt: "ends_at",
  status: "status",
  notice: "notice",
};

const PEOPLE_FILTERS: Record<string, string> = {
  night: "p.night_requested = 1 AND p.tier = 'day' AND p.status = 'active'",
  waitlist: "p.status = 'waitlist'",
  crew: "u.role <> 'attendee'",
};

const peopleFilter = (name: string | undefined) => (name && Object.hasOwn(PEOPLE_FILTERS, name) ? PEOPLE_FILTERS[name] : "1 = 1");

/** Spreadsheets run cells that start with these characters as formulas. */
const csvCell = (value: unknown) => {
  const text = String(value ?? "");
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
};

const like = (query: string) => `%${query.replace(/[\\%_]/g, "\\$&")}%`;

export const adminRoutes = new Hono<AppEnv>()
  .use(requireRole("admin"))
  .use(async (c, next) => {
    await next();
    if (c.req.method !== "GET") forgetCached();
  })
  .get("/settings", async (c) => ok(c, await getSettings(c.env)))
  .put("/settings", async (c) => {
    const patch = await readBody(c, settingsSchema);
    const next = { ...(await getSettings(c.env)), ...patch };
    await saveSettings(c.env, next);
    await promoteWaitlist(c.env, next);
    await audit(c.env, c.get("user").id, "settings.save", null, patch).run();
    return ok(c, next);
  })
  .get("/overview", async (c) => {
    const [counts, conflicts] = await c.env.DB.batch<Record<string, unknown>>([
      c.env.DB.prepare(
        `SELECT (SELECT COUNT(*) FROM users) AS users,
                (SELECT COUNT(*) FROM passes WHERE status = 'active') AS passes,
                (SELECT COUNT(*) FROM passes WHERE status = 'waitlist') AS waitlist,
                (SELECT COUNT(*) FROM passes WHERE night_requested = 1 AND tier = 'day' AND status = 'active') AS nightRequests,
                (SELECT COUNT(*) FROM squads) AS squads,
                (SELECT COUNT(*) FROM entries) AS entries,
                (SELECT COUNT(*) FROM roster) AS roster,
                (SELECT COUNT(*) FROM push_subscriptions) AS phones`,
      ),
      // An offline admit the server would have refused: the same pass was used twice.
      c.env.DB.prepare(
        `SELECT s.id, s.pass_id AS passId, u.name, s.zone, s.result, s.at FROM scans s
         LEFT JOIN passes p ON p.id = s.pass_id LEFT JOIN users u ON u.id = p.user_id
         WHERE s.offline = 1 AND s.direction = 'in' AND s.result <> 'admit' ORDER BY s.at DESC LIMIT ?`,
      ).bind(PAGE),
    ]);
    return ok(c, { counts: counts?.results[0] ?? {}, conflicts: conflicts?.results ?? [] });
  })
  .get("/people", async (c) => {
    const query = (c.req.query("q") ?? "").trim().slice(0, 80);
    const { results } = await c.env.DB.prepare(
      `SELECT u.id, u.email, u.name, u.college, u.roll, u.role, p.id AS passId, p.tier, p.status
       FROM users u LEFT JOIN passes p ON p.user_id = u.id
       WHERE ${peopleFilter(c.req.query("filter"))}
         AND (?1 = '%%' OR u.email LIKE ?1 ESCAPE '\\' OR u.name LIKE ?1 ESCAPE '\\' OR u.roll LIKE ?1 ESCAPE '\\' OR p.id LIKE ?1 ESCAPE '\\')
       ORDER BY u.created_at DESC LIMIT ?2`,
    )
      .bind(like(query), PAGE)
      .all<Pick<UserRow, "email" | "role">>();
    return ok(
      c,
      results.map((row) => ({ ...row, role: roleOf(c.env, row) })),
    );
  })
  .patch("/people/:id", async (c) => {
    const id = param(c, "id");
    const patch = await readBody(c, personPatchSchema);
    if (!patch.role && !patch.name) throw new ApiError(422, "nothing_changed", "Change something first.");
    if (patch.role && id === c.get("user").id) throw new ApiError(409, "own_role", "You cannot change your own role.");
    const [updated] = await c.env.DB.batch([
      c.env.DB.prepare("UPDATE users SET role = COALESCE(?1, role), name = COALESCE(?2, name) WHERE id = ?3").bind(patch.role ?? null, patch.name ?? null, id),
      // The old name is signed into the certificate on their phone, so a new one replaces it.
      ...(patch.name ? [c.env.DB.prepare("UPDATE passes SET epoch = epoch + 1 WHERE user_id = ?").bind(id)] : []),
      audit(c.env, c.get("user").id, "person.set", id, patch.name ? { ...patch, name: "changed" } : patch),
    ]);
    if (!updated?.meta.changes) throw new ApiError(404, "no_person", "No such person.");
    return ok(c, patch);
  })
  .patch("/passes/:id", async (c) => {
    const id = param(c, "id");
    const patch = await readBody(c, passPatchSchema);
    // A new epoch retires the old certificate on every gate phone.
    const [updated] = await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE passes SET status = COALESCE(?1, status), tier = COALESCE(?2, tier), epoch = epoch + 1,
           night_requested = CASE WHEN ?2 IS NULL THEN night_requested ELSE 0 END WHERE id = ?3`,
      ).bind(patch.status ?? null, patch.tier ?? null, id),
      audit(c.env, c.get("user").id, "pass.set", id, patch),
    ]);
    if (!updated?.meta.changes) throw new ApiError(404, "no_pass", "No such pass.");
    if (patch.status === "revoked") await promoteWaitlist(c.env, await getSettings(c.env));
    return ok(c, patch);
  })
  .post("/roster", async (c) => {
    const { emails } = await readBody(c, rosterSchema);
    const hashes = await Promise.all(emails.map((email) => hmac(c.env, "roster", email)));
    const insert = c.env.DB.prepare("INSERT INTO roster (email_hash) VALUES (?) ON CONFLICT DO NOTHING");
    const upgrade = c.env.DB.prepare(
      `UPDATE passes SET tier = 'night', epoch = epoch + 1, night_requested = 0
       WHERE tier = 'day' AND user_id = (SELECT id FROM users WHERE email = ? AND is_bit = 1)`,
    );
    const outcomes = await c.env.DB.batch([
      ...hashes.map((hash) => insert.bind(hash)),
      ...emails.map((email) => upgrade.bind(email)),
      audit(c.env, c.get("user").id, "roster.add", null, { count: emails.length }),
    ]);
    const added = outcomes.slice(0, hashes.length).reduce((sum, outcome) => sum + outcome.meta.changes, 0);
    return ok(c, { added });
  })
  .patch("/events/:id", async (c) => {
    const id = param(c, "id");
    const patch = await readBody(c, eventPatchSchema);
    if (patch.placeId && !findPlace(patch.placeId)) throw new ApiError(422, "no_place", "That place is not on the map.");
    const fields = Object.entries(patch).filter(([key, value]) => value !== undefined && Object.hasOwn(EVENT_COLUMNS, key));
    if (!fields.length) throw new ApiError(422, "nothing_changed", "Change something first.");
    const assignments = fields.map(([key]) => `${EVENT_COLUMNS[key as keyof FestEvent]} = ?`).join(", ");
    const [updated] = await c.env.DB.batch([
      c.env.DB.prepare(`UPDATE events SET ${assignments} WHERE id = ?`).bind(...fields.map(([, value]) => value), id),
      audit(c.env, c.get("user").id, "event.edit", id, patch),
    ]);
    if (!updated?.meta.changes) throw new ApiError(404, "no_event", "No such event.");
    c.executionCtx.waitUntil(liveHub(c.env).broadcast({ type: "events" }));
    return ok(c, await findEvent(c.env, id));
  })
  .get("/events/:id/entries", async (c) => {
    const id = param(c, "id");
    const { results } = await c.env.DB.prepare(
      `SELECT s.id AS squadId, s.name AS squad, lead.name AS leader, lead.phone, lead.college,
              (SELECT GROUP_CONCAT(u.name, '; ' ORDER BY u.name) FROM users u WHERE u.id IN (SELECT value FROM json_each(e.member_ids))) AS players
       FROM entries e JOIN squads s ON s.id = e.squad_id JOIN users lead ON lead.id = s.leader_id
       WHERE e.event_id = ? ORDER BY e.created_at`,
    )
      .bind(id)
      .all<Record<string, unknown>>();
    if (c.req.query("format") !== "csv") return ok(c, results);
    await audit(c.env, c.get("user").id, "entries.export", id).run();
    const header = ["squad", "leader", "phone", "college", "players"];
    const csv = [header.join(","), ...results.map((row) => header.map((key) => csvCell(row[key])).join(","))].join("\r\n");
    return c.body(csv, 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${id.replace(/[^\w-]/g, "")}-entries.csv"`,
    });
  })
  .put("/events/:id/results", async (c) => {
    const event = await findEvent(c.env, param(c, "id"));
    if (!event) throw new ApiError(404, "no_event", "No such event.");
    const { places } = await readBody(c, resultsSchema);
    const hasDuplicate = (key: "squadId" | "position") => new Set(places.map((place) => place[key])).size !== places.length;
    if (hasDuplicate("squadId") || hasDuplicate("position")) throw new ApiError(422, "duplicate_place", "Each place needs a different squad.");
    const entered = await c.env.DB.prepare("SELECT squad_id FROM entries WHERE event_id = ?").bind(event.id).all<{ squad_id: string }>();
    if (places.some((place) => !entered.results.some((row) => row.squad_id === place.squadId))) {
      throw new ApiError(422, "not_entered", "That squad did not enter this event.");
    }
    await c.env.DB.batch([
      c.env.DB.prepare("DELETE FROM results WHERE event_id = ?").bind(event.id),
      ...places.map((place) =>
        c.env.DB.prepare("INSERT INTO results (event_id, position, squad_id, points) VALUES (?, ?, ?, ?)").bind(
          event.id,
          place.position,
          place.squadId,
          event.points?.[place.position - 1] ?? 0,
        ),
      ),
      c.env.DB.prepare("UPDATE events SET status = 'done' WHERE id = ?").bind(event.id),
      audit(c.env, c.get("user").id, "results.set", event.id, places),
    ]);
    c.executionCtx.waitUntil(liveHub(c.env).broadcast({ type: "leaderboard" }));
    return ok(c, { saved: places.length });
  })
  .post("/announcements", async (c) => {
    const { title, body, urgent } = await readBody(c, announcementSchema);
    await c.env.DB.batch([
      c.env.DB.prepare("INSERT INTO announcements (title, body, urgent, created_at) VALUES (?, ?, ?, ?)").bind(title, body, urgent ? 1 : 0, Date.now()),
      audit(c.env, c.get("user").id, "announce", null, { title, urgent }),
    ]);
    const hub = liveHub(c.env);
    c.executionCtx.waitUntil(Promise.all([hub.broadcast({ type: "announcement" }), urgent ? hub.startPush() : null]));
    return ok(c, { sent: true }, 201);
  })
  .delete("/announcements/:id", async (c) => {
    await c.env.DB.batch([
      c.env.DB.prepare("DELETE FROM announcements WHERE id = ?").bind(Number(param(c, "id"))),
      audit(c.env, c.get("user").id, "announce.delete", param(c, "id")),
    ]);
    c.executionCtx.waitUntil(liveHub(c.env).broadcast({ type: "announcement" }));
    return ok(c, { deleted: true });
  })
  .post("/print/bands", async (c) => {
    const count = Math.min(MAX_BANDS, Math.max(1, Math.floor(Number(c.req.query("count")) || DEFAULT_BANDS)));
    await audit(c.env, c.get("user").id, "bands.print", null, { count }).run();
    return ok(c, await Promise.all(Array.from({ length: count }, () => newBand(c.env))));
  })
  .get("/print/stamps", async (c) => {
    const stamps = STAMP_PLACES.map(async (id) => ({
      id,
      name: findPlace(id)?.name ?? id,
      url: `${c.env.ORIGIN}/s/${await stampCode(c.env, id)}`,
    }));
    return ok(c, await Promise.all(stamps));
  })
  .get("/audit", async (c) => {
    const { results } = await c.env.DB.prepare(
      "SELECT a.id, a.action, a.target, a.detail, a.at, u.email AS actor FROM audit a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.id DESC LIMIT 100",
    ).all();
    return ok(c, results);
  });
