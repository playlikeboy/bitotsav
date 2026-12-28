import {
  BAND_PREFIX,
  gateDayStart,
  newId,
  parseId,
  type ScanMethod,
  type ScanOutcome,
  type ScanResult,
  type Tier,
  verifyQr,
  ZONE_TIERS,
  type Zone,
} from "@bitotsav/shared";
import type { Env } from "../env.ts";
import { hmac, passPublicKey, safeEqual } from "./crypto.ts";

const BAND_SIGNATURE_LENGTH = 10;

const bandSignature = async (env: Env, id: string) => {
  const digest = await hmac(env, "band", id);
  // Upper-case letters and digits keep the printed QR small.
  return digest
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(0, BAND_SIGNATURE_LENGTH);
};

/** What a wristband says after its prefix. The offline gate list is keyed by this too. */
export const signedBand = async (env: Env, id: string): Promise<string> => `${id}:${await bandSignature(env, id)}`;

export const newBand = async (env: Env): Promise<string> => `${BAND_PREFIX}${await signedBand(env, newId())}`;

export async function readBand(env: Env, text: string): Promise<string | null> {
  if (!text.startsWith(BAND_PREFIX)) return null;
  const [rawId = "", signature = ""] = text.slice(BAND_PREFIX.length).split(":");
  const id = parseId(rawId);
  return id && safeEqual(signature, await bandSignature(env, id)) ? id : null;
}

export interface ScanRequest {
  id: string;
  zone: Zone;
  direction: "in" | "out";
  method: ScanMethod;
  passId: string | null;
  /** Set when the pass could not be trusted or read, before the database is asked. */
  failure: ScanResult | null;
  crewId: string;
  at: number;
  offline: boolean;
}

interface HolderRow {
  id: string;
  tier: Tier;
  name: string | null;
  college: string | null;
  changed_at: number | null;
}

const findHolder = (env: Env, passId: string, zone: Zone) =>
  env.DB.prepare(
    `SELECT p.id, p.tier, u.name, u.college, pr.changed_at
     FROM passes p JOIN users u ON u.id = p.user_id
     LEFT JOIN presence pr ON pr.pass_id = p.id AND pr.zone = ?2
     WHERE p.id = ?1`,
  )
    .bind(passId, zone)
    .first<HolderRow>();

/** Someone who left last night without a scan counts as outside again today. */
const IS_INSIDE = "pr.inside = 1 AND pr.changed_at >= ?10";
const DECIDE_IN = `CASE
  WHEN p.status = 'revoked' THEN 'revoked'
  WHEN p.status = 'waitlist' THEN 'waitlist'
  WHEN instr(?7, p.tier) = 0 THEN 'wrong_tier'
  WHEN ${IS_INSIDE} THEN 'already_inside'
  ELSE 'admit' END`;
const DECIDE_OUT = `CASE WHEN ${IS_INSIDE} AND ?7 <> '' THEN 'exit' ELSE 'not_inside' END`;

/**
 * Decides and records in one D1 transaction. Two gates scanning the same pass at the same
 * moment are serialised, so exactly one admits it.
 *
 * Presence follows what happened at the gate, not only what was allowed. A gate with no
 * signal has already let the person through, and someone scanned out has left even if
 * nobody scanned them in. Those scans can arrive hours late, so an older scan never
 * overwrites a newer one.
 */
async function decide(env: Env, scan: ScanRequest, passId: string): Promise<ScanResult> {
  const rows = await env.DB.batch<{ result: ScanResult }>([
    env.DB.prepare(
      `INSERT INTO scans (id, pass_id, zone, direction, method, result, crew_id, offline, at)
       SELECT ?1, p.id, ?3, ?4, ?5, ${scan.direction === "in" ? DECIDE_IN : DECIDE_OUT}, ?6, ?8, ?9
       FROM passes p LEFT JOIN presence pr ON pr.pass_id = p.id AND pr.zone = ?3
       WHERE p.id = ?2
       ON CONFLICT (id) DO NOTHING`,
    ).bind(scan.id, passId, scan.zone, scan.direction, scan.method, scan.crewId, ZONE_TIERS[scan.zone].join(","), scan.offline ? 1 : 0, scan.at, gateDayStart(scan.at)),
    env.DB.prepare(
      `INSERT INTO presence (pass_id, zone, inside, changed_at)
       SELECT pass_id, zone, direction = 'in', at FROM scans
       WHERE id = ? AND (result IN ('admit', 'exit', 'not_inside') OR (offline = 1 AND result = 'already_inside'))
       ON CONFLICT (pass_id, zone) DO UPDATE SET inside = excluded.inside, changed_at = excluded.changed_at
       WHERE excluded.changed_at >= presence.changed_at`,
    ).bind(scan.id),
    env.DB.prepare("SELECT result FROM scans WHERE id = ?").bind(scan.id),
  ]);
  return rows[2]?.results[0]?.result ?? "unknown";
}

const logFailure = (env: Env, scan: ScanRequest, result: ScanResult) =>
  env.DB.prepare(
    `INSERT INTO scans (id, pass_id, zone, direction, method, result, crew_id, offline, at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
  )
    .bind(scan.id, scan.passId, scan.zone, scan.direction, scan.method, result, scan.crewId, scan.offline ? 1 : 0, scan.at)
    .run();

export async function recordScan(env: Env, scan: ScanRequest): Promise<ScanOutcome> {
  const seen = await env.DB.prepare("SELECT result, pass_id, crew_id FROM scans WHERE id = ?")
    .bind(scan.id)
    .first<{ result: ScanResult; pass_id: string | null; crew_id: string }>();
  const isReplay = seen !== null && seen.crew_id === scan.crewId;
  const passId = isReplay ? seen.pass_id : scan.passId;
  const holder = passId ? await findHolder(env, passId, scan.zone) : null;

  let result: ScanResult;
  if (isReplay) result = seen.result;
  else if (seen) result = "unreadable";
  else if (scan.failure || !holder) {
    result = scan.failure ?? "unknown";
    await logFailure(env, scan, result);
  } else result = await decide(env, scan, holder.id);

  return {
    id: scan.id,
    result,
    passId: holder?.id ?? null,
    name: holder?.name ?? null,
    tier: holder?.tier ?? null,
    college: holder?.college ?? null,
    lastAt: holder?.changed_at ?? null,
    offline: scan.offline,
  };
}

/** Turns whatever the camera saw into a pass id, or the reason it cannot be trusted. */
export async function resolvePayload(env: Env, method: ScanMethod, payload: string): Promise<{ passId: string | null; failure: ScanResult | null }> {
  if (method === "code") return { passId: payload, failure: null };
  if (method === "band") {
    const band = await readBand(env, payload);
    if (!band) return { passId: null, failure: "forged" };
    const row = await env.DB.prepare("SELECT id FROM passes WHERE band = ?").bind(band).first<{ id: string }>();
    return { passId: row?.id ?? null, failure: null };
  }
  const check = verifyQr(payload, { serverPublicKey: passPublicKey(env), nowMs: Date.now() });
  if (!check.ok) return { passId: check.cert?.passId ?? null, failure: check.reason };
  const row = await env.DB.prepare("SELECT epoch FROM passes WHERE id = ?").bind(check.cert.passId).first<{ epoch: number }>();
  const isReplaced = row !== null && row.epoch !== check.cert.epoch;
  return { passId: check.cert.passId, failure: isReplaced ? "replaced" : null };
}

export async function occupancy(env: Env): Promise<Record<Zone, number>> {
  const { results } = await env.DB.prepare("SELECT zone, COUNT(*) AS inside FROM presence WHERE inside = 1 AND changed_at >= ? GROUP BY zone")
    .bind(gateDayStart(Date.now()))
    .all<{ zone: Zone; inside: number }>();
  const find = (zone: Zone) => results.find((row) => row.zone === zone)?.inside ?? 0;
  return { campus: find("campus"), arena: find("arena") };
}
