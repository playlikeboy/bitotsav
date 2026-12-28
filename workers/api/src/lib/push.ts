import { toBase64Url } from "@bitotsav/shared";
import { p256 } from "@noble/curves/nist.js";
import type { Env } from "../env.ts";
import { hexToBytes } from "./crypto.ts";

const encoder = new TextEncoder();
const JWT_SECONDS = 12 * 3600;
const PUSH_TTL_SECONDS = "3600";

/** Only real browser push services, so this can never be used to call arbitrary URLs. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /^[\w-]+\.notify\.windows\.com$/];

export function isPushEndpoint(endpoint: string): boolean {
  const url = URL.parse(endpoint);
  return url?.protocol === "https:" && url.port === "" && !url.username && PUSH_HOSTS.some((host) => host.test(url.hostname));
}

export const vapidPublicKey = (env: Env) => toBase64Url(p256.getPublicKey(hexToBytes(env.VAPID_PRIVATE_KEY), false));

const json = (value: unknown) => toBase64Url(encoder.encode(JSON.stringify(value)));

export function vapidHeader(env: Env, endpoint: string, nowMs: number): string {
  const unsigned = `${json({ typ: "JWT", alg: "ES256" })}.${json({
    aud: new URL(endpoint).origin,
    exp: Math.floor(nowMs / 1000) + JWT_SECONDS,
    sub: env.ORIGIN,
  })}`;
  const signature = p256.sign(encoder.encode(unsigned), hexToBytes(env.VAPID_PRIVATE_KEY));
  return `vapid t=${unsigned}.${toBase64Url(signature)}, k=${vapidPublicKey(env)}`;
}

/**
 * Sends an empty push. The service worker then fetches the newest announcement, so no
 * message text passes through Google, Apple or Mozilla. Returns false if the phone is gone.
 */
export async function sendPush(endpoint: string, authorization: string): Promise<boolean> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: authorization, TTL: PUSH_TTL_SECONDS, Urgency: "high" },
    redirect: "manual",
  });
  await response.body?.cancel();
  return response.status !== 404 && response.status !== 410;
}
