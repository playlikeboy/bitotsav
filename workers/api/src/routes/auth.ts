import { BIT_COLLEGE, canonicalEmail, isBitEmail, istDay, otpRequestSchema, otpVerifySchema } from "@bitotsav/shared";
import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import type { AppContext, AppEnv, Env, UserRow } from "../env.ts";
import { hmac, randomOtp, randomToken, safeEqual } from "../lib/crypto.ts";
import { sendOtp } from "../lib/email.ts";
import { ApiError, ok, readBody } from "../lib/http.ts";
import { toMe } from "../lib/rows.ts";
import { currentUser, endSession, startSession } from "../lib/session.ts";

const OTP_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_BROWSER = 5;
const MAX_SENDS_PER_EMAIL = 10;
const SEND_WINDOW_MS = 3_600_000;
const BROWSER_COOKIE = "__Host-otp";

const isAdminEmail = (env: Env, email: string) =>
  (env.ADMIN_EMAILS ?? "")
    .toLowerCase()
    .split(",")
    .map((entry) => canonicalEmail(entry.trim()))
    .includes(email);

async function requireHuman(c: AppContext, token: string) {
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret: c.env.TURNSTILE_SECRET, response: token, remoteip: c.req.header("CF-Connecting-IP") }),
  });
  const outcome = (await response.json().catch(() => ({ success: false }))) as { success: boolean };
  if (!outcome.success) throw new ApiError(403, "not_human", "The browser check expired. Try again.");
}

const limitByIp = async (c: AppContext) => {
  const { success } = await c.env.RL_IP.limit({ key: `auth:${c.req.header("CF-Connecting-IP")}` });
  if (!success) throw new ApiError(429, "slow_down", "Too many sign-ins from this network. Try again in a minute.");
};

const otpHash = (env: Env, email: string, code: string) => hmac(env, "otp", `${email}:${code}`);

/** Names the browser that asked for a code. Only that browser can use the code. */
async function browserHash(c: AppContext): Promise<string> {
  const known = getCookie(c, BROWSER_COOKIE);
  const token = known ?? randomToken();
  if (!known) setCookie(c, BROWSER_COOKIE, token, { path: "/", secure: true, httpOnly: true, sameSite: "Lax", maxAge: SEND_WINDOW_MS / 1000 });
  return hmac(c.env, "browser", token);
}

async function storeOtp(env: Env, email: string, browser: string, code: string) {
  const now = Date.now();
  const stored = await env.DB.prepare(
    `INSERT INTO otps (email, browser, code_hash, expires_at, window_start)
     SELECT ?1, ?2, ?3, ?4, ?5
     WHERE (SELECT COALESCE(SUM(sends), 0) FROM otps WHERE email = ?1 AND window_start >= ?6) < ?8
     ON CONFLICT (email, browser) DO UPDATE SET
       code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0,
       sends = CASE WHEN otps.window_start < ?6 THEN 1 ELSE otps.sends + 1 END,
       window_start = CASE WHEN otps.window_start < ?6 THEN excluded.window_start ELSE otps.window_start END
     WHERE otps.sends < ?7 OR otps.window_start < ?6
     RETURNING sends`,
  )
    .bind(email, browser, await otpHash(env, email, code), now + OTP_MINUTES * 60_000, now, now - SEND_WINDOW_MS, MAX_SENDS_PER_BROWSER, MAX_SENDS_PER_EMAIL)
    .first();
  if (!stored) throw new ApiError(429, "too_many_codes", "That is a lot of codes. Use the newest one, or try again in an hour.");
}

async function spendDailyEmail(env: Env) {
  const spent = await env.DB.prepare("INSERT INTO email_days (day, sent) VALUES (?1, 1) ON CONFLICT (day) DO UPDATE SET sent = sent + 1 WHERE sent < ?2 RETURNING sent")
    .bind(istDay(Date.now()), Number(env.EMAIL_DAILY_LIMIT))
    .first();
  if (spent) return;
  console.error("email_daily_limit_reached");
  throw new ApiError(503, "email_limit", "We have sent all of today's sign-in emails. Try again after midnight, or ask the help desk.");
}

/** Counts the attempt before comparing, so parallel guesses cannot dodge the limit. */
async function consumeOtp(env: Env, email: string, browser: string, code: string) {
  const row = await env.DB.prepare("UPDATE otps SET attempts = attempts + 1 WHERE email = ? AND browser = ? AND attempts < ? AND expires_at > ? RETURNING code_hash")
    .bind(email, browser, MAX_ATTEMPTS, Date.now())
    .first<{ code_hash: string }>();
  if (!row) throw new ApiError(401, "code_expired", "That code has expired, or was sent to another browser. Ask for a new one here.");
  if (!safeEqual(row.code_hash, await otpHash(env, email, code))) {
    throw new ApiError(401, "wrong_code", "That code is not right. Check the newest email.");
  }
  // The row stays, spent, so the hourly send limit survives a successful sign-in.
  const { meta } = await env.DB.prepare("UPDATE otps SET expires_at = 0 WHERE email = ? AND browser = ? AND code_hash = ? AND expires_at > 0")
    .bind(email, browser, row.code_hash)
    .run();
  if (!meta.changes) throw new ApiError(401, "code_expired", "That code has already been used.");
}

const upsertUser = (env: Env, email: string) =>
  env.DB.prepare(
    `INSERT INTO users (id, email, is_bit, college, role, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT (email) DO UPDATE SET role = CASE WHEN ?5 = 'admin' THEN 'admin' ELSE users.role END
     RETURNING id, email, name, phone, college, roll, is_bit, role`,
  )
    .bind(crypto.randomUUID(), email, isBitEmail(email) ? 1 : 0, isBitEmail(email) ? BIT_COLLEGE : null, isAdminEmail(env, email) ? "admin" : "attendee", Date.now())
    .first<UserRow>();

export const authRoutes = new Hono<AppEnv>()
  .post("/otp", async (c) => {
    const { email, turnstile } = await readBody(c, otpRequestSchema);
    await limitByIp(c);
    await requireHuman(c, turnstile);
    const code = randomOtp();
    await storeOtp(c.env, email, await browserHash(c), code);
    await spendDailyEmail(c.env);
    await sendOtp(c.env, email, code, OTP_MINUTES);
    return ok(c, { sent: true, minutes: OTP_MINUTES });
  })
  .post("/verify", async (c) => {
    const { email, code } = await readBody(c, otpVerifySchema);
    await limitByIp(c);
    await consumeOtp(c.env, email, await browserHash(c), code);
    const user = await upsertUser(c.env, email);
    if (!user) throw new Error("User upsert returned nothing");
    await endSession(c);
    await startSession(c, user.id);
    return ok(c, await toMe(c.env, user));
  })
  .post("/logout", async (c) => {
    await endSession(c);
    return ok(c, { signedOut: true });
  })
  .get("/me", async (c) => {
    const user = await currentUser(c);
    return ok(c, user ? await toMe(c.env, user) : null);
  });
