import { p256 } from "@noble/curves/nist.js";
import { decodeBase45, encodeBase45, fromBase64Url, toBase64Url } from "./base45.ts";
import { TIERS, type Tier } from "./constants.ts";

/*
 * A pass QR has two parts:
 *   certificate  signed once by the server: who, which tier, which phone key
 *   live proof   signed by the phone every STEP_SECONDS with a key it cannot export
 * A gate phone needs only the server's PUBLIC key to check both, so it works with no
 * network, and a stolen gate phone cannot mint passes. A screenshot dies in seconds.
 */
export const STEP_SECONDS = 15;
/** Steps of clock drift allowed each way. */
export const STEP_TOLERANCE = 2;
export const NAME_BYTES = 24;
export const PASS_PREFIX = "BT1:";
export const BAND_PREFIX = "BW1:";

const VERSION = 1;
const SIGNATURE_BYTES = 64;
const DEVICE_KEY_BYTES = 33;
const ID_BYTES = 5;
const FIXED_BYTES = 1 + ID_BYTES + 1 + 2 + 2 + 1;
const LIVE_BYTES = 4 + SIGNATURE_BYTES;
const SECONDS_PER_DAY = 86_400;
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export interface PassCert {
  passId: string;
  tier: Tier;
  epoch: number;
  /** Days since the Unix epoch. The pass is valid through this day. */
  expiryDay: number;
  name: string;
  deviceKey: Uint8Array;
}

export type PassFailure = "unreadable" | "forged" | "expired" | "stale" | "revoked" | "replaced";
export type PassCheck = { ok: true; cert: PassCert } | { ok: false; reason: PassFailure; cert?: PassCert };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const concat = (...parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};

const uint = (value: number, bytes: number) => Uint8Array.from({ length: bytes }, (_, i) => Math.floor(value / 256 ** (bytes - 1 - i)) & 0xff);

const readUint = (bytes: Uint8Array) => bytes.reduce((value, byte) => value * 256 + byte, 0);

export function encodeId(bytes: Uint8Array): string {
  let bits = bytes.reduce((value, byte) => value * 256n + BigInt(byte), 0n);
  let out = "";
  for (let i = 0; i < (bytes.length * 8) / 5; i++) {
    out = CROCKFORD[Number(bits % 32n)] + out;
    bits /= 32n;
  }
  return out;
}

function decodeId(id: string): Uint8Array {
  const value = [...id].reduce((sum, char) => sum * 32n + BigInt(CROCKFORD.indexOf(char)), 0n);
  return Uint8Array.from({ length: ID_BYTES }, (_, i) => Number((value >> BigInt(8 * (ID_BYTES - 1 - i))) & 0xffn));
}

export const newId = () => encodeId(crypto.getRandomValues(new Uint8Array(ID_BYTES)));

/** Accepts what a person might type at a gate: lower case, spaces, dashes, O for 0. */
export function parseId(input: string): string | null {
  const id = input.toUpperCase().replace(/[\s-]/g, "").replaceAll("O", "0").replace(/[IL]/g, "1");
  return id.length === 8 && [...id].every((char) => CROCKFORD.includes(char)) ? id : null;
}

export const formatId = (id: string) => `${id.slice(0, 4)}-${id.slice(4)}`;

/** Cuts on a character boundary so Devanagari names never end in half a letter. */
export function fitName(name: string): string {
  let out = "";
  for (const { segment } of new Intl.Segmenter().segment(name.trim())) {
    if (encoder.encode(out + segment).length > NAME_BYTES) break;
    out += segment;
  }
  return out.trim();
}

const certMessage = (body: Uint8Array) => concat(encoder.encode("bitotsav:cert:v1"), body);

const liveMessage = (cert: Pick<PassCert, "passId" | "epoch">, step: number) =>
  concat(encoder.encode("bitotsav:live:v1"), decodeId(cert.passId), uint(cert.epoch, 2), uint(step, 4));

export const currentStep = (nowMs: number) => Math.floor(nowMs / 1000 / STEP_SECONDS);
export const toDay = (ms: number) => Math.floor(ms / 1000 / SECONDS_PER_DAY);

export function isDeviceKey(bytes: Uint8Array): boolean {
  if (bytes.length !== DEVICE_KEY_BYTES) return false;
  try {
    p256.Point.fromBytes(bytes).assertValidity();
    return true;
  } catch {
    return false;
  }
}

/** WebCrypto exports 65 uncompressed bytes; the certificate carries 33. */
export function compressKey(raw: Uint8Array): Uint8Array {
  return concat(Uint8Array.of(((raw[64] as number) & 1) === 1 ? 3 : 2), raw.slice(1, 33));
}

export const publicKeyOf = (privateKey: Uint8Array) => p256.getPublicKey(privateKey, true);

export function issueCert(cert: PassCert, serverKey: Uint8Array): string {
  const name = encoder.encode(fitName(cert.name));
  const body = concat(
    Uint8Array.of(VERSION),
    decodeId(cert.passId),
    Uint8Array.of(TIERS.indexOf(cert.tier)),
    uint(cert.epoch, 2),
    uint(cert.expiryDay, 2),
    Uint8Array.of(name.length),
    name,
    cert.deviceKey,
  );
  return toBase64Url(concat(body, p256.sign(certMessage(body), serverKey)));
}

interface ParsedCert {
  cert: PassCert;
  body: Uint8Array;
  signature: Uint8Array;
  rest: Uint8Array;
}

function parseCert(bytes: Uint8Array): ParsedCert | null {
  if (bytes.length < FIXED_BYTES || bytes[0] !== VERSION) return null;
  const nameLength = bytes[FIXED_BYTES - 1] as number;
  const bodyLength = FIXED_BYTES + nameLength + DEVICE_KEY_BYTES;
  const tier = TIERS[bytes[1 + ID_BYTES] as number];
  if (!tier || nameLength > NAME_BYTES || bytes.length < bodyLength + SIGNATURE_BYTES) return null;
  return {
    cert: {
      passId: encodeId(bytes.slice(1, 1 + ID_BYTES)),
      tier,
      epoch: readUint(bytes.slice(7, 9)),
      expiryDay: readUint(bytes.slice(9, 11)),
      name: decoder.decode(bytes.slice(FIXED_BYTES, FIXED_BYTES + nameLength)),
      deviceKey: bytes.slice(bodyLength - DEVICE_KEY_BYTES, bodyLength),
    },
    body: bytes.slice(0, bodyLength),
    signature: bytes.slice(bodyLength, bodyLength + SIGNATURE_BYTES),
    rest: bytes.slice(bodyLength + SIGNATURE_BYTES),
  };
}

export function readCert(encoded: string): PassCert | null {
  const bytes = fromBase64Url(encoded);
  return bytes ? (parseCert(bytes)?.cert ?? null) : null;
}

/** `sign` is WebCrypto on a phone; tests pass a plain function. */
export async function buildQr(encodedCert: string, nowMs: number, sign: (message: Uint8Array<ArrayBuffer>) => Promise<Uint8Array>): Promise<string> {
  const bytes = fromBase64Url(encodedCert);
  const parsed = bytes && parseCert(bytes);
  if (!bytes || !parsed) throw new Error("This pass certificate is damaged. Refresh your pass.");
  const step = currentStep(nowMs);
  const signature = await sign(liveMessage(parsed.cert, step));
  return PASS_PREFIX + encodeBase45(concat(bytes, uint(step, 4), signature));
}

const verifies = (signature: Uint8Array, message: Uint8Array, key: Uint8Array) => {
  try {
    // WebCrypto may emit high-S signatures, so lowS must be off.
    return p256.verify(signature, message, key, { lowS: false });
  } catch {
    return false;
  }
};

export interface VerifyOptions {
  serverPublicKey: Uint8Array;
  nowMs: number;
  revoked?: ReadonlySet<string>;
  epochs?: Readonly<Record<string, number>>;
}

export function verifyQr(text: string, options: VerifyOptions): PassCheck {
  const bytes = text.startsWith(PASS_PREFIX) ? decodeBase45(text.slice(PASS_PREFIX.length)) : null;
  const parsed = bytes && parseCert(bytes);
  if (!parsed || parsed.rest.length !== LIVE_BYTES) return { ok: false, reason: "unreadable" };

  const { cert, body, signature, rest } = parsed;
  if (!verifies(signature, certMessage(body), options.serverPublicKey)) return { ok: false, reason: "forged" };
  const step = readUint(rest.slice(0, 4));
  if (!verifies(rest.slice(4), liveMessage(cert, step), cert.deviceKey)) return { ok: false, reason: "forged" };

  // Past this point the pass is genuine, so the gate can be told whose it is.
  if (Math.abs(step - currentStep(options.nowMs)) > STEP_TOLERANCE) return { ok: false, reason: "stale", cert };
  if (toDay(options.nowMs) > cert.expiryDay) return { ok: false, reason: "expired", cert };
  if (options.revoked?.has(cert.passId)) return { ok: false, reason: "revoked", cert };
  if ((options.epochs?.[cert.passId] ?? cert.epoch) > cert.epoch) return { ok: false, reason: "replaced", cert };
  return { ok: true, cert };
}
