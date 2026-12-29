import { deviceSchema, fromBase64Url, gateDayStart, isDeviceKey, issueCert, istDay, newId, type PassStatus, type PassView, type Zone } from "@bitotsav/shared";
import { Hono } from "hono";
import type { AppEnv, Env, UserRow } from "../env.ts";
import { hmac, passSigningKey } from "../lib/crypto.ts";
import { ApiError, ok, readBody } from "../lib/http.ts";
import { isListed } from "../lib/roster.ts";
import { limitWrites, requireRole } from "../lib/session.ts";
import { getSettings, passExpiryDay } from "../lib/settings.ts";
import { creatureSeed } from "./public.ts";

interface PassRow {
  id: string;
  status: PassStatus;
  epoch: number;
  device_key: string;
  band: string | null;
}

const MAX_MOVES_PER_DAY = 4;
/** Longer than the fest, so deleting an account is no way to hand a second pass to a friend. */
const REMAKE_AFTER_MS = 4 * 86_400_000;

const findPass = (env: Env, userId: string) => env.DB.prepare("SELECT id, status, epoch, device_key, band FROM passes WHERE user_id = ?").bind(userId).first<PassRow>();

async function toView(env: Env, pass: PassRow, user: UserRow, deviceKey: string | undefined): Promise<PassView> {
  const { results } = await env.DB.prepare("SELECT zone FROM presence WHERE pass_id = ? AND inside = 1 AND changed_at >= ?")
    .bind(pass.id, gateDayStart(Date.now()))
    .all<{ zone: Zone }>();
  const isThisPhone = pass.status === "active" && deviceKey === pass.device_key;
  return {
    id: pass.id,
    status: pass.status,
    epoch: pass.epoch,
    hasBand: pass.band !== null,
    inside: results.map((row) => row.zone),
    cert: isThisPhone
      ? issueCert(
          {
            passId: pass.id,
            epoch: pass.epoch,
            expiryDay: passExpiryDay(await getSettings(env), Date.now()),
            name: user.name ?? "",
            deviceKey: fromBase64Url(pass.device_key) as Uint8Array,
          },
          passSigningKey(env),
        )
      : null,
  };
}

function checkDeviceKey(deviceKey: string) {
  const bytes = fromBase64Url(deviceKey);
  if (!bytes || !isDeviceKey(bytes)) throw new ApiError(422, "bad_device", "This phone made an invalid key. Reload and try again.");
}

async function refuseRemake(env: Env, email: string) {
  const voided = await env.DB.prepare("SELECT MAX(at) AS at FROM voided WHERE email_hash = ? AND at > ?")
    .bind(await hmac(env, "voided", email), Date.now() - REMAKE_AFTER_MS)
    .first<{ at: number | null }>();
  if (!voided?.at) return;
  const from = new Date(voided.at + REMAKE_AFTER_MS).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", hour: "numeric" });
  throw new ApiError(409, "deleted_recently", `You deleted an account with a pass. You can make a new pass from ${from}, or ask the help desk.`);
}

/** Only people on the list get one. `tier` is left over from when day events had passes too. */
async function createPass(env: Env, user: UserRow, deviceKey: string) {
  const settings = await getSettings(env);
  if (!settings.passesOpen) throw new ApiError(403, "passes_closed", "Passes are not open right now.");
  if (!(await isListed(env, user.email))) {
    throw new ApiError(
      403,
      "not_listed",
      "Night passes are for hostel residents and people the fest team has added, and this email is not on that list. Day events need no pass.",
    );
  }
  await refuseRemake(env, user.email);
  await env.DB.prepare(
    `INSERT INTO passes (id, user_id, tier, status, device_key, created_at)
     VALUES (?, ?, 'night', 'active', ?, ?) ON CONFLICT (user_id) DO NOTHING`,
  )
    .bind(newId(), user.id, deviceKey, Date.now())
    .run();
}

export const passRoutes = new Hono<AppEnv>()
  .use(requireRole("attendee"), limitWrites)
  .get("/", async (c) => {
    const user = c.get("user");
    const pass = await findPass(c.env, user.id);
    return ok(c, {
      pass: pass && (await toView(c.env, pass, user, c.req.query("device"))),
      isListed: await isListed(c.env, user.email),
      seed: await creatureSeed(c.env, user.id),
      serverTime: Date.now(),
    });
  })
  .post("/", async (c) => {
    const user = c.get("user");
    const { deviceKey } = await readBody(c, deviceSchema);
    checkDeviceKey(deviceKey);
    if (!user.name || !user.phone || !user.college) throw new ApiError(409, "profile_needed", "Add your name, phone and college first.");
    await createPass(c.env, user, deviceKey);
    const pass = await findPass(c.env, user.id);
    if (!pass) throw new Error("Pass insert returned nothing");
    return ok(c, await toView(c.env, pass, user, deviceKey), 201);
  })
  .post("/device", async (c) => {
    const user = c.get("user");
    const { deviceKey } = await readBody(c, deviceSchema);
    checkDeviceKey(deviceKey);
    const today = istDay(Date.now());
    const moved = await c.env.DB.prepare(
      `UPDATE passes SET device_key = ?1, epoch = epoch + 1,
         moves = CASE WHEN moves_day = ?2 THEN moves + 1 ELSE 1 END, moves_day = ?2
       WHERE user_id = ?3 AND device_key <> ?1 AND (moves_day IS NOT ?2 OR moves < ?4)
       RETURNING id`,
    )
      .bind(deviceKey, today, user.id, MAX_MOVES_PER_DAY)
      .first();
    const pass = await findPass(c.env, user.id);
    if (!pass) throw new ApiError(404, "no_pass", "You do not have a pass yet.");
    if (!moved && pass.device_key !== deviceKey) {
      throw new ApiError(429, "too_many_moves", "This pass has moved phones too often today. Visit the help desk with your ID.");
    }
    return ok(c, await toView(c.env, pass, user, deviceKey));
  });
