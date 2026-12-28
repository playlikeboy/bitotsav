import { bandSchema, type CrewBundle, scanSchema, shortName, syncSchema, toBase64Url } from "@bitotsav/shared";
import { Hono } from "hono";
import { liveHub } from "../do/live.ts";
import type { AppContext, AppEnv } from "../env.ts";
import { passPublicKey } from "../lib/crypto.ts";
import { occupancy, readBand, recordScan, resolvePayload, signedBand } from "../lib/gate.ts";
import { ApiError, ok, readBody, withoutInternal } from "../lib/http.ts";
import { audit } from "../lib/rows.ts";
import { limitSockets, requireRole } from "../lib/session.ts";
import { getSettings } from "../lib/settings.ts";

const MAX_OFFLINE_AGE_MS = 4 * 86_400_000;
const RECENT_MS = 15 * 60_000;

async function sendCounts(c: AppContext) {
  const inside = await occupancy(c.env);
  const hub = liveHub(c.env);
  await Promise.all(Object.entries(inside).map(([zone, count]) => hub.broadcast({ type: "crowd", zone, inside: count }, "crew")));
}

const tellCrew = (c: AppContext) => c.executionCtx.waitUntil(sendCounts(c).catch((error: Error) => console.error("crowd_broadcast_failed", error.message)));

/** Not limited per user: a busy gate scans faster than the write limit allows. */
export const crewRoutes = new Hono<AppEnv>()
  .use(requireRole("crew"))
  .get("/bundle", async (c) => {
    const [revoked, epochs, bands, holders] = await c.env.DB.batch<{ id: string; epoch: number; band: string; name: string | null }>([
      c.env.DB.prepare("SELECT id FROM passes WHERE status <> 'active' UNION ALL SELECT pass_id FROM voided"),
      c.env.DB.prepare("SELECT id, epoch FROM passes WHERE epoch > 1"),
      c.env.DB.prepare("SELECT id, band FROM passes WHERE band IS NOT NULL"),
      c.env.DB.prepare("SELECT p.id, u.name FROM passes p JOIN users u ON u.id = p.user_id WHERE p.status = 'active'"),
    ]);
    const bandKeys = await Promise.all((bands?.results ?? []).map(async (row) => [await signedBand(c.env, row.band), row.id] as const));
    const bundle: CrewBundle = {
      publicKey: toBase64Url(passPublicKey(c.env)),
      serverTime: Date.now(),
      revoked: (revoked?.results ?? []).map((row) => row.id),
      epochs: Object.fromEntries((epochs?.results ?? []).map((row) => [row.id, row.epoch])),
      bands: Object.fromEntries(bandKeys),
      names: Object.fromEntries((holders?.results ?? []).map((row) => [row.id, shortName(row.name)])),
    };
    return ok(c, bundle);
  })
  .post("/scan", async (c) => {
    const { id, zone, direction, method, payload } = await readBody(c, scanSchema);
    const resolved = await resolvePayload(c.env, method, payload);
    const outcome = await recordScan(c.env, { id, zone, direction, method, ...resolved, crewId: c.get("user").id, at: Date.now(), offline: false });
    if (["admit", "exit", "not_inside"].includes(outcome.result)) tellCrew(c);
    return ok(c, outcome);
  })
  .post("/sync", async (c) => {
    const { scans } = await readBody(c, syncSchema);
    const now = Date.now();
    const outcomes = [];
    // In order, one at a time: an entry and a later exit must land in that order.
    for (const scan of scans.toSorted((a, b) => a.at - b.at)) {
      const at = Math.min(now, Math.max(now - MAX_OFFLINE_AGE_MS, scan.at));
      outcomes.push(await recordScan(c.env, { ...scan, at, failure: null, crewId: c.get("user").id, offline: true }));
    }
    tellCrew(c);
    return ok(c, outcomes);
  })
  .post("/band", async (c) => {
    const { passId, band } = await readBody(c, bandSchema);
    const bandId = await readBand(c.env, band);
    if (!bandId) throw new ApiError(422, "bad_band", "That is not one of our wristbands.");
    try {
      const [updated] = await c.env.DB.batch([
        c.env.DB.prepare("UPDATE passes SET band = ? WHERE id = ? AND status = 'active'").bind(bandId, passId),
        audit(c.env, c.get("user").id, "band.bind", passId),
      ]);
      if (!updated?.meta.changes) throw new ApiError(404, "no_pass", "No active pass has that code.");
    } catch (error) {
      if (String((error as Error).message).includes("UNIQUE")) throw new ApiError(409, "band_used", "That wristband is already on someone else.");
      throw error;
    }
    return ok(c, { bound: true });
  })
  .get("/stats", async (c) => {
    const settings = await getSettings(c.env);
    const recent = await c.env.DB.prepare("SELECT result, COUNT(*) AS count FROM scans WHERE at > ? GROUP BY result")
      .bind(Date.now() - RECENT_MS)
      .all<{ result: string; count: number }>();
    return ok(c, {
      inside: await occupancy(c.env),
      arenaCapacity: settings.arenaCapacity,
      recent: Object.fromEntries(recent.results.map((row) => [row.result, row.count])),
    });
  })
  .get("/live", async (c) => {
    await limitSockets(c);
    return liveHub(c.env).fetch(new Request(c.req.raw, { headers: withoutInternal(c.req.raw.headers, { "X-Audience": "crew" }) }));
  });
