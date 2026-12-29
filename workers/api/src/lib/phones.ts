import type { PushSubscriptionInput } from "@bitotsav/shared";
import type { Env } from "../env.ts";
import type { Phone } from "./push.ts";

/** Newest phones kept for one account. */
const PHONES_PER_ACCOUNT = 5;
/** Anyone may ask for alerts without an account, so a script must not be able to fill the table. */
const MAX_SIGNED_OUT = 20_000;

interface StoredPhone extends Phone {
  id: number;
}
interface KnownPhone extends StoredPhone {
  userId: string | null;
}

/**
 * The next phones an alert goes to. News reaches all of them. A start reaches phones that want
 * every event, and those of people who are entered in one of the events that are starting.
 */
export async function phonesFor(env: Env, eventIds: readonly string[], afterId: number, limit: number): Promise<StoredPhone[]> {
  const { results } = await env.DB.prepare(
    `SELECT id, endpoint, p256dh, auth FROM push_subscriptions
     WHERE id > ?1 AND (?2 = '[]' OR events = 'all' OR (events = 'mine' AND user_id IN (
       SELECT member.value FROM entries, json_each(entries.member_ids) AS member
       WHERE entries.event_id IN (SELECT value FROM json_each(?2)))))
     ORDER BY id LIMIT ?3`,
  )
    .bind(afterId, JSON.stringify(eventIds), limit)
    .all<StoredPhone>();
  return results;
}

export async function forgetPhones(env: Env, ids: readonly number[]): Promise<void> {
  if (!ids.length) return;
  await env.DB.prepare("DELETE FROM push_subscriptions WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).run();
}

/** The row for this phone, or for the address it had before its browser changed it. */
export const findPhone = (env: Env, { endpoint, replaces }: PushSubscriptionInput): Promise<KnownPhone | null> =>
  env.DB.prepare("SELECT id, endpoint, p256dh, auth, user_id AS userId FROM push_subscriptions WHERE endpoint IN (?1, ?2) ORDER BY endpoint = ?1 DESC LIMIT 1")
    .bind(endpoint, replaces ?? endpoint)
    .first<KnownPhone>();

export async function hasRoomForSignedOut(env: Env): Promise<boolean> {
  const row = await env.DB.prepare("SELECT 1 FROM push_subscriptions WHERE user_id IS NULL LIMIT 1 OFFSET ?")
    .bind(MAX_SIGNED_OUT - 1)
    .first();
  return row === null;
}

export async function updatePhone(env: Env, id: number, userId: string | null, { endpoint, keys, events }: PushSubscriptionInput): Promise<void> {
  await env.DB.prepare("UPDATE push_subscriptions SET endpoint = ?, p256dh = ?, auth = ?, user_id = ?, events = COALESCE(?, events) WHERE id = ?")
    .bind(endpoint, keys.p256dh, keys.auth, userId, events ?? null, id)
    .run();
}

export async function addPhone(env: Env, userId: string | null, { endpoint, keys, events }: PushSubscriptionInput): Promise<void> {
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO push_subscriptions (endpoint, p256dh, auth, user_id, events, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, events = excluded.events`,
    ).bind(endpoint, keys.p256dh, keys.auth, userId, events ?? "all", Date.now()),
    env.DB.prepare(
      "DELETE FROM push_subscriptions WHERE user_id = ?1 AND id NOT IN (SELECT id FROM push_subscriptions WHERE user_id = ?1 ORDER BY id DESC LIMIT ?2)",
    ).bind(userId, PHONES_PER_ACCOUNT),
  ]);
}
