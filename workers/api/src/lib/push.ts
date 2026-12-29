import { type LiveAlert, toBase64Url } from "@bitotsav/shared";
import { p256 } from "@noble/curves/nist.js";
import type { Env } from "../env.ts";
import { hexToBytes } from "./crypto.ts";
import { sealMessage } from "./seal.ts";

const encoder = new TextEncoder();
const JWT_SECONDS = 12 * 3600;
const SEND_TIMEOUT_MS = 10_000;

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

export interface Phone {
  endpoint: string;
  p256dh: string | null;
  auth: string | null;
}

export type PushMessage = Pick<LiveAlert, "id" | "title" | "body" | "url">;

/** `gone` means the phone will never answer again, so it can be forgotten. */
export type Delivery = "sent" | "gone" | "failed";

/**
 * Returns a sender for one round of messages. The signature is made once for each push
 * service and shared by its phones. A phone without keys gets an empty push, and its
 * service worker then fetches the words from us.
 */
export function pushSender(env: Env, nowMs = Date.now()): (phone: Phone, message: PushMessage, keepSeconds: number) => Promise<Delivery> {
  const signatures = new Map<string, string>();
  const signatureFor = (endpoint: string): string => {
    const { origin } = new URL(endpoint);
    const signature = signatures.get(origin) ?? vapidHeader(env, endpoint, nowMs);
    signatures.set(origin, signature);
    return signature;
  };
  return async ({ endpoint, p256dh, auth }, message, keepSeconds) => {
    const headers = new Headers({ Authorization: signatureFor(endpoint), TTL: String(keepSeconds), Urgency: "high" });
    const init: RequestInit = { method: "POST", headers, redirect: "manual", signal: AbortSignal.timeout(SEND_TIMEOUT_MS) };
    if (p256dh && auth) {
      headers.set("Content-Encoding", "aes128gcm");
      headers.set("Content-Type", "application/octet-stream");
      init.body = await sealMessage(JSON.stringify(message), { p256dh, auth });
    }
    const response = await fetch(endpoint, init);
    await response.body?.cancel();
    if (response.status === 404 || response.status === 410) return "gone";
    return response.ok ? "sent" : "failed";
  };
}
