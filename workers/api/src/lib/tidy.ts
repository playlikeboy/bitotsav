import type { Env } from "../env.ts";
import { getSettings } from "./settings.ts";

const DAY_MS = 86_400_000;
const KEEP_AFTER_FEST_DAYS = 90;

/** Nightly: drop dead sessions, and forget personal details once the fest is long over. */
export async function tidy(env: Env, now = Date.now()) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now),
    env.DB.prepare("DELETE FROM otps WHERE window_start < ?").bind(now - DAY_MS),
  ]);
  const { startDate, days } = await getSettings(env);
  if (!startDate || now < Date.parse(startDate) + (days + KEEP_AFTER_FEST_DAYS) * DAY_MS) return;
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET phone = NULL, roll = NULL WHERE role = 'attendee'"),
    env.DB.prepare("DELETE FROM scans"),
    env.DB.prepare("DELETE FROM presence"),
    env.DB.prepare("DELETE FROM voided"),
    env.DB.prepare("DELETE FROM roster"),
    env.DB.prepare("DELETE FROM push_subscriptions"),
  ]);
}
