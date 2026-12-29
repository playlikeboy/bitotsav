import { canonicalEmail, ROLES, type Role } from "@bitotsav/shared";
import type { MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { AppContext, AppEnv, Env, UserRow } from "../env.ts";
import { hmac, randomToken } from "./crypto.ts";
import { ApiError } from "./http.ts";

const COOKIE = "__Host-sid";
const SESSION_DAYS = 60;
const DAY_MS = 86_400_000;
const COOKIE_OPTIONS = { path: "/", secure: true, httpOnly: true, sameSite: "Lax" } as const;

const isAdminEmail = (env: Env, email: string) =>
  (env.ADMIN_EMAILS ?? "")
    .toLowerCase()
    .split(",")
    .map((entry) => canonicalEmail(entry.trim()))
    .includes(email);

/**
 * Only the ADMIN_EMAILS secret makes someone an admin, and it is read on every request. So a
 * changed database row cannot open the admin page, and taking an address off the list closes
 * it at once. The stored role only says who is gate crew.
 */
export function roleOf(env: Env, { email, role }: Pick<UserRow, "email" | "role">): Role {
  if (isAdminEmail(env, email)) return "admin";
  return role === "admin" ? "attendee" : role;
}

export async function startSession(c: AppContext, userId: string) {
  const token = randomToken();
  await c.env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await hmac(c.env, "session", token), userId, Date.now() + SESSION_DAYS * DAY_MS)
    .run();
  setCookie(c, COOKIE, token, { ...COOKIE_OPTIONS, maxAge: SESSION_DAYS * 86_400 });
}

export async function endSession(c: AppContext) {
  const token = getCookie(c, COOKIE);
  if (token)
    await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(await hmac(c.env, "session", token))
      .run();
  deleteCookie(c, COOKIE, COOKIE_OPTIONS);
}

export async function currentUser(c: AppContext): Promise<UserRow | null> {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const user = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.phone, u.college, u.roll, u.is_bit, u.role, u.shown
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
    .bind(await hmac(c.env, "session", token), Date.now())
    .first<UserRow>();
  return user && { ...user, role: roleOf(c.env, user) };
}

/** Roles are ordered: an admin can do everything crew can. */
export const requireRole =
  (role: Role): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const user = await currentUser(c);
    if (!user) throw new ApiError(401, "signed_out", "Sign in to continue.");
    if (ROLES.indexOf(user.role) < ROLES.indexOf(role)) throw new ApiError(403, "not_allowed", "Your account cannot open this.");
    c.set("user", user);
    await next();
  };

/** A whole campus shares a few addresses, so this only stops a script opening thousands at once. */
export async function limitSockets(c: AppContext): Promise<void> {
  const { success } = await c.env.RL_SOCKET.limit({ key: `socket:${c.req.header("CF-Connecting-IP")}` });
  if (!success) throw new ApiError(429, "slow_down", "Too many connections from this network. Try again in a minute.");
}

export const limitWrites: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.req.method !== "GET") {
    const { success } = await c.env.RL_USER.limit({ key: c.get("user").id });
    if (!success) throw new ApiError(429, "slow_down", "Too many changes at once. Wait a minute.");
  }
  await next();
};
