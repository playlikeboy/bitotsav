import { p256 } from "@noble/curves/nist.js";
import { beforeAll, describe, expect, it } from "vitest";
import {
  buildQr,
  compressKey,
  decodeBase45,
  encodeBase45,
  fitName,
  formatId,
  isDeviceKey,
  issueCert,
  newId,
  PASS_PREFIX,
  type PassCert,
  parseId,
  publicKeyOf,
  readCert,
  STEP_SECONDS,
  toDay,
  verifyQr,
} from "../src/index.ts";

const NOW = Date.UTC(2027, 2, 20, 12);
const serverKey = p256.utils.randomSecretKey();
const serverPublicKey = publicKeyOf(serverKey);

let phone: CryptoKeyPair;
let deviceKey: Uint8Array;
const signWith = (pair: CryptoKeyPair) => async (message: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, message));
const newPhone = async () => {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign"])) as CryptoKeyPair;
  return { pair, key: compressKey(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))) };
};
const makeCert = (over: Partial<PassCert> = {}) =>
  issueCert({ passId: "K7Q29XMD", tier: "night", epoch: 3, expiryDay: toDay(NOW) + 2, name: "Asha Kumari", deviceKey, ...over }, serverKey);

beforeAll(async () => {
  const made = await newPhone();
  phone = made.pair;
  deviceKey = made.key;
});

describe("base45", () => {
  it("matches the RFC 9285 examples", () => {
    expect(encodeBase45(new TextEncoder().encode("AB"))).toBe("BB8");
    expect(encodeBase45(new TextEncoder().encode("Hello!!"))).toBe("%69 VD92EX0");
    expect(new TextDecoder().decode(decodeBase45("QED8WEX0") as Uint8Array)).toBe("ietf!");
  });
  it("round-trips odd and even lengths", () => {
    for (const length of [0, 1, 2, 33, 64]) {
      const bytes = crypto.getRandomValues(new Uint8Array(length));
      expect(decodeBase45(encodeBase45(bytes))).toEqual(bytes);
    }
  });
  it("rejects bad characters, bad lengths and overflow", () => {
    for (const bad of ["a", "ab", "GGW", ":::", "::"]) expect(decodeBase45(bad)).toBeNull();
  });
});

describe("pass ids", () => {
  it("survives how people read codes aloud", () => {
    expect(parseId("k7q2-9xmd")).toBe("K7Q29XMD");
    expect(parseId(" o0il 1234 ")).toBe("00111234");
    expect(parseId("K7Q2")).toBeNull();
    expect(parseId("K7Q2-9XMU")).toBeNull();
  });
  it("makes valid, distinct ids", () => {
    const ids = Array.from({ length: 500 }, newId);
    expect(new Set(ids).size).toBe(500);
    expect(ids.every((id) => parseId(formatId(id)) === id)).toBe(true);
  });
});

describe("certificates", () => {
  it("round-trips every field", () => {
    expect(readCert(makeCert())).toEqual({
      passId: "K7Q29XMD",
      tier: "night",
      epoch: 3,
      expiryDay: toDay(NOW) + 2,
      name: "Asha Kumari",
      deviceKey,
    });
  });
  it("never cuts a Devanagari letter in half", () => {
    const name = fitName("श्रीनिवास रामानुजन अय्यंगार");
    expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(24);
    expect(name).not.toContain("\uFFFD");
  });
  it("accepts only real curve points as phone keys", () => {
    expect(isDeviceKey(deviceKey)).toBe(true);
    expect(isDeviceKey(new Uint8Array(33))).toBe(false);
    expect(isDeviceKey(deviceKey.slice(1))).toBe(false);
  });
});

describe("gate check", () => {
  const options = { serverPublicKey, nowMs: NOW };

  it("admits a live pass with no network", async () => {
    const qr = await buildQr(makeCert(), NOW, signWith(phone));
    const check = verifyQr(qr, options);
    expect(check).toMatchObject({ ok: true, cert: { passId: "K7Q29XMD", name: "Asha Kumari", tier: "night" } });
  });
  it("stays inside QR alphanumeric mode and version 10", async () => {
    const qr = await buildQr(makeCert({ name: "A".repeat(24) }), NOW, signWith(phone));
    expect(qr).toMatch(/^[0-9A-Z $%*+\-./:]+$/);
    expect(qr.length).toBeLessThanOrEqual(395);
  });
  it("rejects a screenshot once it is older than the drift window", async () => {
    const qr = await buildQr(makeCert(), NOW, signWith(phone));
    expect(verifyQr(qr, { ...options, nowMs: NOW + STEP_SECONDS * 2_000 }).ok).toBe(true);
    expect(verifyQr(qr, { ...options, nowMs: NOW + STEP_SECONDS * 3_000 })).toMatchObject({ ok: false, reason: "stale" });
    expect(verifyQr(qr, { ...options, nowMs: NOW - STEP_SECONDS * 3_000 })).toMatchObject({ ok: false, reason: "stale" });
  });
  it("rejects a pass signed by anyone but the server", async () => {
    const fake = issueCert({ passId: "K7Q29XMD", tier: "night", epoch: 3, expiryDay: toDay(NOW) + 2, name: "Mallory", deviceKey }, p256.utils.randomSecretKey());
    expect(verifyQr(await buildQr(fake, NOW, signWith(phone)), options)).toEqual({ ok: false, reason: "forged" });
  });
  it("rejects a copied certificate shown from another phone", async () => {
    const thief = await newPhone();
    expect(verifyQr(await buildQr(makeCert(), NOW, signWith(thief.pair)), options)).toEqual({ ok: false, reason: "forged" });
  });
  it("rejects any flipped byte", async () => {
    const bytes = decodeBase45((await buildQr(makeCert(), NOW, signWith(phone))).slice(4)) as Uint8Array;
    for (let i = 0; i < bytes.length; i += 7) {
      const tampered = bytes.slice();
      tampered[i] = (tampered[i] as number) ^ 1;
      expect(verifyQr(PASS_PREFIX + encodeBase45(tampered), options).ok, `byte ${i}`).toBe(false);
    }
  });
  it("rejects revoked, replaced and expired passes, and still names the holder", async () => {
    const qr = await buildQr(makeCert(), NOW, signWith(phone));
    expect(verifyQr(qr, { ...options, revoked: new Set(["K7Q29XMD"]) })).toMatchObject({ reason: "revoked", cert: { name: "Asha Kumari" } });
    expect(verifyQr(qr, { ...options, epochs: { K7Q29XMD: 4 } })).toMatchObject({ ok: false, reason: "replaced" });
    const old = await buildQr(makeCert({ expiryDay: toDay(NOW) - 1 }), NOW, signWith(phone));
    expect(verifyQr(old, options)).toMatchObject({ ok: false, reason: "expired" });
  });
  it("calls random text unreadable instead of throwing", () => {
    for (const text of ["", "https://example.com", "BT1:", "BT1:AAA", `BT1:${"0".repeat(300)}`, "eyJpZCI6ImFiYyJ9"]) {
      expect(verifyQr(text, options)).toEqual({ ok: false, reason: "unreadable" });
    }
  });
});
