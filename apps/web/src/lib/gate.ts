import {
  BAND_PREFIX,
  type CrewBundle,
  fromBase64Url,
  gateDayStart,
  PASS_PREFIX,
  parseId,
  type QueuedScan,
  type ScanMethod,
  type ScanOutcome,
  type ScanResult,
  verifyQr,
  ZONE_TIERS,
  type Zone,
} from "@bitotsav/shared";
import { del, get, set, update } from "idb-keyval";
import { ApiFailure, api } from "./api.ts";
import { serverNow } from "./clock.ts";

/*
 * With a signal the server decides. Without one, this phone checks the signatures itself,
 * using the public key and the lists it downloaded earlier, and queues the scan. It also
 * remembers who it let in, so the same pass cannot walk straight through one dead gate twice.
 */
export interface GateScan {
  zone: Zone;
  direction: "in" | "out";
  method: ScanMethod;
  payload: string;
}
export interface GateOutcome extends ScanOutcome {
  /** Set when the phone could not check something a person should check. */
  warning?: string;
}

const BUNDLE_KEY = "gate-bundle";
const QUEUE_KEY = "gate-queue";
const LOCAL_KEY = "gate-inside";
const SYNC_BATCH = 100;
/** After this the person may have left past another gate, so the phone warns and does not refuse. */
const REFUSE_REPEAT_MS = 15 * 60_000;

export function readInput(text: string): Pick<GateScan, "method" | "payload"> | null {
  const trimmed = text.trim();
  if (trimmed.startsWith(PASS_PREFIX)) return { method: "qr", payload: trimmed };
  if (trimmed.startsWith(BAND_PREFIX)) return { method: "band", payload: trimmed };
  const id = parseId(trimmed);
  return id ? { method: "code", payload: id } : null;
}

export async function downloadBundle(): Promise<CrewBundle> {
  const bundle = await api<CrewBundle>("/crew/bundle");
  await set(BUNDLE_KEY, bundle);
  return bundle;
}

export const savedBundle = (): Promise<CrewBundle | undefined> => get<CrewBundle>(BUNDLE_KEY);
/** On signing out. Scans still waiting to be sent hold no names and stay. */
export const forgetGate = async (): Promise<void> => {
  await Promise.all([del(BUNDLE_KEY), del(LOCAL_KEY)]);
};
export const queueLength = async (): Promise<number> => (await get<QueuedScan[]>(QUEUE_KEY))?.length ?? 0;

type Inside = Record<string, { isInside: boolean; at: number }>;
const insideKey = (passId: string, zone: Zone) => `${passId}/${zone}`;

const remember = (passId: string, zone: Zone, isInside: boolean, at: number) =>
  update<Inside>(LOCAL_KEY, (inside = {}) => ({ ...inside, [insideKey(passId, zone)]: { isInside, at } }));

const blank = (id: string, result: ScanResult): GateOutcome => ({ id, result, passId: null, name: null, tier: null, college: null, lastAt: null, offline: true });

/** Works out whose pass it is and whether it can be trusted, with nothing but saved data. */
function identify(scan: GateScan, id: string, bundle: CrewBundle): GateOutcome {
  if (scan.method === "qr") {
    const serverPublicKey = fromBase64Url(bundle.publicKey) as Uint8Array;
    const check = verifyQr(scan.payload, { serverPublicKey, nowMs: serverNow(), revoked: new Set(bundle.revoked), epochs: bundle.epochs });
    const { cert } = check;
    const known = { ...blank(id, check.ok ? "admit" : check.reason), passId: cert?.passId ?? null, name: cert?.name ?? null, tier: cert?.tier ?? null };
    return check.ok && !ZONE_TIERS[scan.zone].includes(check.cert.tier) ? { ...known, result: "wrong_tier" } : known;
  }
  const passId = scan.method === "code" ? scan.payload : (bundle.bands[scan.payload.slice(BAND_PREFIX.length)] ?? null);
  if (!passId) return blank(id, "unknown");
  if (bundle.revoked.includes(passId)) return { ...blank(id, "revoked"), passId };
  const name = bundle.names[passId];
  // A pass made since the last download is refused too. Its owner can show the code on their phone.
  if (!name) return { ...blank(id, "unknown"), warning: "This phone has no such pass on its saved list. Ask for the code on their phone." };
  if (scan.zone === "arena" && scan.direction === "in") {
    return { ...blank(id, "unreadable"), passId, name, warning: "With no signal the arena can only take the code on a phone." };
  }
  return { ...blank(id, "admit"), passId, name, warning: "No signal, so this was not fully checked. Match the name to their college ID." };
}

async function decideOffline(scan: GateScan, id: string): Promise<GateOutcome> {
  const bundle = await savedBundle();
  if (!bundle) throw new ApiFailure("offline", "No signal, and this phone has not downloaded the gate list yet. Find a signal once.");
  const outcome = identify(scan, id, bundle);
  if (outcome.result !== "admit" || !outcome.passId) return outcome;

  const last = (await get<Inside>(LOCAL_KEY))?.[insideKey(outcome.passId, scan.zone)];
  const at = serverNow();
  const isRepeat = scan.direction === "in" && last?.isInside === true && last.at >= gateDayStart(at);
  if (isRepeat && at - last.at < REFUSE_REPEAT_MS) return { ...outcome, result: "already_inside", lastAt: last.at };
  const queued: QueuedScan = { id, passId: outcome.passId, zone: scan.zone, direction: scan.direction, method: scan.method, at };
  await update<QueuedScan[]>(QUEUE_KEY, (queue = []) => [...queue, queued]);
  await remember(outcome.passId, scan.zone, scan.direction === "in", at);
  const result = scan.direction === "in" ? "admit" : "exit";
  return isRepeat ? { ...outcome, result, warning: "This phone let the same pass in earlier today. Match the name to their college ID." } : { ...outcome, result };
}

/** A login page on campus Wi-Fi or a broken server is as good as no signal. The queue must keep moving. */
const isUnreachable = (error: unknown) => error instanceof ApiFailure && (error.code === "offline" || error.code === "bad_reply" || error.status >= 500);

export async function scanPass(scan: GateScan): Promise<GateOutcome> {
  // The same id is used online and offline, so a scan the server already saw is not counted twice.
  const id = crypto.randomUUID();
  if (!navigator.onLine) return decideOffline(scan, id);
  try {
    const outcome = await api<ScanOutcome>("/crew/scan", { method: "POST", body: { id, ...scan }, timeoutMs: 4000 });
    if (outcome.passId && (outcome.result === "admit" || outcome.result === "exit")) {
      await remember(outcome.passId, scan.zone, outcome.result === "admit", serverNow());
    }
    return outcome;
  } catch (error) {
    if (isUnreachable(error)) return decideOffline(scan, id);
    throw error;
  }
}

/** Sends queued scans, oldest first. Returns how many are still waiting. */
export async function sendQueue(): Promise<number> {
  const batch = ((await get<QueuedScan[]>(QUEUE_KEY)) ?? []).slice(0, SYNC_BATCH);
  if (!batch.length) return 0;
  await api("/crew/sync", { method: "POST", body: { scans: batch } });
  const sent = new Set(batch.map((scan) => scan.id));
  await update<QueuedScan[]>(QUEUE_KEY, (queue = []) => queue.filter((scan) => !sent.has(scan.id)));
  return queueLength();
}
