import { compressKey, toBase64Url } from "@bitotsav/shared";
import { get, set } from "idb-keyval";

export interface Device {
  /** Public half, sent to the server and printed into the pass certificate. */
  key: string;
  sign: (message: Uint8Array<ArrayBuffer>) => Promise<Uint8Array>;
}

const STORE_KEY = "pass-key";
const CURVE = { name: "ECDSA", namedCurve: "P-256" };

let pending: Promise<Device> | undefined;

async function load(): Promise<Device> {
  let pair = await get<CryptoKeyPair>(STORE_KEY);
  if (!pair) {
    // Not extractable: even code running on this page cannot copy the private half off the phone.
    pair = await crypto.subtle.generateKey(CURVE, false, ["sign", "verify"]);
    await set(STORE_KEY, pair);
  }
  const { privateKey, publicKey } = pair;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", publicKey));
  return {
    key: toBase64Url(compressKey(raw)),
    sign: async (message) => new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, message)),
  };
}

export function getDevice(): Promise<Device> {
  pending ??= load().catch((error: unknown) => {
    pending = undefined;
    throw error;
  });
  return pending;
}
