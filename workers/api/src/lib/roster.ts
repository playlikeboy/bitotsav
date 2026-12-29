import type { Env } from "../env.ts";
import { hmac } from "./crypto.ts";

/*
 * Who may make a night pass: hostel residents, and guests the team has added. The list holds
 * keyed hashes, so a copy of the database does not say who lives on campus.
 */
const hashEmail = (env: Env, email: string) => hmac(env, "roster", email);
const hashAll = async (env: Env, emails: readonly string[]) => JSON.stringify(await Promise.all(emails.map((email) => hashEmail(env, email))));

/** Kept in `voided` in place of an email hash, so someone put back on the list can make a new pass at once. */
const TAKEN_OFF_LIST = "taken-off-list";

export async function isListed(env: Env, email: string): Promise<boolean> {
  const row = await env.DB.prepare("SELECT 1 FROM roster WHERE email_hash = ?")
    .bind(await hashEmail(env, email))
    .first();
  return row !== null;
}

export async function countListed(env: Env): Promise<number> {
  return (await env.DB.prepare("SELECT COUNT(*) AS count FROM roster").first<number>("count")) ?? 0;
}

export async function addToList(env: Env, emails: readonly string[]): Promise<number> {
  const { meta } = await env.DB.prepare("INSERT INTO roster (email_hash) SELECT value FROM json_each(?) WHERE true ON CONFLICT DO NOTHING")
    .bind(await hashAll(env, emails))
    .run();
  return meta.changes;
}

/**
 * A pass must not outlive its place on the list. `voided` tells gates without a signal to refuse
 * it too. A pass the team cancelled stays as it is, or going off the list and on again would undo that.
 */
export async function takeOffList(env: Env, emails: readonly string[]): Promise<{ removed: number; passes: number }> {
  const list = JSON.stringify(emails);
  const [removed, passes] = await env.DB.batch([
    env.DB.prepare("DELETE FROM roster WHERE email_hash IN (SELECT value FROM json_each(?))").bind(await hashAll(env, emails)),
    env.DB.prepare(
      `INSERT INTO voided (pass_id, email_hash, at)
       SELECT p.id, ?1, ?2 FROM passes p JOIN users u ON u.id = p.user_id WHERE p.status = 'active' AND u.email IN (SELECT value FROM json_each(?3))`,
    ).bind(TAKEN_OFF_LIST, Date.now(), list),
    env.DB.prepare("DELETE FROM passes WHERE status = 'active' AND user_id IN (SELECT id FROM users WHERE email IN (SELECT value FROM json_each(?)))").bind(list),
  ]);
  return { removed: removed?.meta.changes ?? 0, passes: passes?.meta.changes ?? 0 };
}
