import { fromBase64Url } from "@bitotsav/shared";

/*
 * Web Push message encryption (RFC 8291, with the aes128gcm coding of RFC 8188). Only the
 * phone holds the key that opens a message, so Google, Apple and Mozilla carry it unread.
 */
const encoder = new TextEncoder();
const CURVE = { name: "ECDH", namedCurve: "P-256" } as const;
const SALT_BYTES = 16;
const RECORD_BYTES = 4096;
const KEY_BITS = 128;
const NONCE_BITS = 96;
const SECRET_BITS = 256;
/** Marks the last record, which for us is the only one. */
const LAST_RECORD = 2;

type Bytes = Uint8Array<ArrayBuffer>;

export interface PhoneKeys {
  p256dh: string;
  auth: string;
}

/** Fresh for every message. Tests pass fixed ones to compare with the example in the RFC. */
export interface SealSecrets {
  salt: Bytes;
  sender: CryptoKeyPair;
}

const join = (...parts: Uint8Array[]): Bytes => {
  const all = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
};

async function derive(secret: Bytes, salt: Bytes, info: Bytes, bits: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bits));
}

async function freshSecrets(): Promise<SealSecrets> {
  const sender = (await crypto.subtle.generateKey(CURVE, false, ["deriveBits"])) as CryptoKeyPair;
  return { salt: crypto.getRandomValues(new Uint8Array(SALT_BYTES)), sender };
}

/** Throws when the phone's key is not a point on the curve. */
export async function sealMessage(text: string, phone: PhoneKeys, secrets?: SealSecrets): Promise<Bytes> {
  const { salt, sender } = secrets ?? (await freshSecrets());
  const phoneKey = fromBase64Url(phone.p256dh) as Bytes;
  const ourKey = new Uint8Array((await crypto.subtle.exportKey("raw", sender.publicKey)) as ArrayBuffer);
  // The types here call the field `$public`. The standard and the runtime both read `public`.
  const agreement = { name: "ECDH", public: await crypto.subtle.importKey("raw", phoneKey, CURVE, false, []) } as unknown as SubtleCryptoDeriveKeyAlgorithm;
  const shared = new Uint8Array(await crypto.subtle.deriveBits(agreement, sender.privateKey, SECRET_BITS));

  const secret = await derive(shared, fromBase64Url(phone.auth) as Bytes, join(encoder.encode("WebPush: info\0"), phoneKey, ourKey), SECRET_BITS);
  const [contentKey, nonce] = await Promise.all([
    derive(secret, salt, encoder.encode("Content-Encoding: aes128gcm\0"), KEY_BITS),
    derive(secret, salt, encoder.encode("Content-Encoding: nonce\0"), NONCE_BITS),
  ]);
  const key = await crypto.subtle.importKey("raw", contentKey, "AES-GCM", false, ["encrypt"]);
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, join(encoder.encode(text), Uint8Array.of(LAST_RECORD)));

  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, RECORD_BYTES);
  return join(salt, recordSize, Uint8Array.of(ourKey.length), ourKey, new Uint8Array(sealed));
}
