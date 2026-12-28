import { publicKeyOf, toBase64Url } from "@bitotsav/shared";
import type { Env } from "../env.ts";

const encoder = new TextEncoder();

export const hexToBytes = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));

export const randomToken = () => toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

/** Uniform six digits: values that would bias the modulo are redrawn. */
export function randomOtp(): string {
  const limit = 4_294_000_000;
  let value = limit;
  while (value >= limit) value = crypto.getRandomValues(new Uint32Array(1))[0] as number;
  return String(value % 1_000_000).padStart(6, "0");
}

export type HmacPurpose = "session" | "otp" | "roster" | "stamp" | "band" | "creature" | "browser" | "voided";

let imported: { secret: string; key: CryptoKey } | undefined;
async function secretKey(secret: string): Promise<CryptoKey> {
  if (imported?.secret === secret) return imported.key;
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  imported = { secret, key };
  return key;
}

/** One secret, separated by purpose, so a value from one feature is useless in another. */
export async function hmac(env: Env, purpose: HmacPurpose, value: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", await secretKey(env.APP_SECRET), encoder.encode(`${purpose}:${value}`))));
}

export function safeEqual(a: string, b: string): boolean {
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  return left.length === right.length && crypto.subtle.timingSafeEqual(left, right);
}

export const passSigningKey = (env: Env) => hexToBytes(env.PASS_SIGNING_KEY);
export const passPublicKey = (env: Env) => publicKeyOf(passSigningKey(env));

const STAMP_SIGNATURE_LENGTH = 14;
export const stampCode = async (env: Env, placeId: string) => `${placeId}.${(await hmac(env, "stamp", placeId)).slice(0, STAMP_SIGNATURE_LENGTH)}`;

export async function readStampCode(env: Env, code: string): Promise<string | null> {
  const placeId = code.slice(0, code.indexOf("."));
  return safeEqual(code, await stampCode(env, placeId)) ? placeId : null;
}
