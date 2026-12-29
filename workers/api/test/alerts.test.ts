import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { type Announcement, fromBase64Url, type LiveAlert, type StartChoice, toBase64Url } from "@bitotsav/shared";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type LiveHub, liveHub } from "../src/do/live.ts";
import { sealMessage } from "../src/lib/seal.ts";
import { getSettings, saveSettings } from "../src/lib/settings.ts";
import { announceStarts } from "../src/lib/starts.ts";
import { tidy } from "../src/lib/tidy.ts";
import { call, type Person, person, testEnv } from "./helpers.ts";

type Bytes = Uint8Array<ArrayBuffer>;
const CURVE = { name: "ECDH", namedCurve: "P-256" } as const;
const FCM = "https://fcm.googleapis.com/fcm/send/";

/** A browser as our server sees it: an address, two public values, and a private key it keeps. */
interface Handset {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  open: (sealed: Bytes) => Promise<unknown>;
}

const bytes = (text: string) => fromBase64Url(text) as Bytes;
const hkdf = async (secret: Bytes, salt: Bytes, info: Bytes, bits: number) =>
  crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]), bits);

async function openSealed(sealed: Bytes, privateKey: CryptoKey, ownKey: Bytes, auth: Bytes): Promise<string> {
  const [salt, theirKey, box] = [sealed.slice(0, 16), sealed.slice(21, 86), sealed.slice(86)];
  const agreement = { name: "ECDH", public: await crypto.subtle.importKey("raw", theirKey, CURVE, false, []) } as unknown as SubtleCryptoDeriveKeyAlgorithm;
  const shared = new Uint8Array(await crypto.subtle.deriveBits(agreement, privateKey, 256));
  const text = (value: string) => new TextEncoder().encode(value);
  const secret = new Uint8Array(await hkdf(shared, auth, new Uint8Array([...text("WebPush: info\0"), ...ownKey, ...theirKey]), 256));
  const key = await crypto.subtle.importKey("raw", await hkdf(secret, salt, text("Content-Encoding: aes128gcm\0"), 128), "AES-GCM", false, ["decrypt"]);
  const iv = await hkdf(secret, salt, text("Content-Encoding: nonce\0"), 96);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, box));
  expect(plain.at(-1)).toBe(2);
  return new TextDecoder().decode(plain.slice(0, -1));
}

async function handset(endpoint: string): Promise<Handset> {
  const pair = (await crypto.subtle.generateKey(CURVE, false, ["deriveBits"])) as CryptoKeyPair;
  const ownKey = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return {
    endpoint,
    keys: { p256dh: toBase64Url(ownKey), auth: toBase64Url(auth) },
    open: async (sealed) => JSON.parse(await openSealed(sealed, pair.privateKey, ownKey, auth)),
  };
}

interface Delivered {
  url: string;
  headers: Headers;
  body: Bytes;
}
let admin: Person;
beforeAll(async () => {
  admin = await person({ role: "admin" });
});

let delivered: Delivered[] = [];
let answer: (url: string) => number | Promise<number>;

beforeEach(() => {
  delivered = [];
  answer = () => 201;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input as string, init as RequestInit);
    delivered.push({ url: request.url, headers: request.headers, body: new Uint8Array(await request.arrayBuffer()) });
    return new Response(null, { status: await answer(request.url) });
  });
});
afterEach(async () => {
  // An alert still on its way would reach the phones of the next test.
  await deliverAll();
  vi.restoreAllMocks();
});

const subscribe = (phone: Handset, who: Person | null = null, events?: StartChoice) => {
  const body = { endpoint: phone.endpoint, keys: phone.keys, events };
  return who ? who.send("POST", "/push", body) : call("/push", { method: "POST", body });
};
/** Subscribes and forgets the welcome message, so a test sees only what comes next. */
const alerted = async (name: string, who: Person | null = null, events?: StartChoice) => {
  const phone = await handset(`${FCM}${name}`);
  await subscribe(phone, who, events);
  delivered = [];
  return phone;
};
const storedPhones = async () =>
  (
    await env.DB.prepare("SELECT endpoint, user_id AS userId, events FROM push_subscriptions ORDER BY id").all<{
      endpoint: string;
      userId: string | null;
      events: string;
    }>()
  ).results;
const noPhones = () => env.DB.prepare("DELETE FROM push_subscriptions").run();
/** The alarms go off by themselves. Starting one by hand could run it twice at once, which never happens for real. */
const deliverAll = () =>
  vi.waitFor(async () => {
    expect(await runInDurableObject(liveHub(env), async (_, state) => (await state.storage.list()).size)).toBe(0);
  }, 10_000);
const names = () => delivered.map(({ url }) => url.slice(FCM.length)).sort();

describe("sealing a message", () => {
  it("gives the bytes of the example in RFC 8291, appendix A", async () => {
    const [x, y] = ["BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8", "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"].map(
      bytes,
    ) as [Bytes, Bytes];
    const jwk = { kty: "EC", crv: "P-256", x: toBase64Url(x.slice(1, 33)), y: toBase64Url(x.slice(33)) };
    const sender = {
      publicKey: await crypto.subtle.importKey("raw", x, CURVE, true, []),
      privateKey: await crypto.subtle.importKey("jwk", { ...jwk, d: toBase64Url(y) }, CURVE, false, ["deriveBits"]),
    };
    const phone = { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" };
    const sealed = await sealMessage("When I grow up, I want to be a watermelon", phone, { salt: bytes("DGv6ra1nlYgDCS1FRnbzlw"), sender });
    expect(toBase64Url(sealed)).toBe(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
    );
  });

  it("uses a new key and salt each time", async () => {
    const { keys } = await handset(`${FCM}twice`);
    const [first, second] = await Promise.all([sealMessage("same words", keys), sealMessage("same words", keys)]);
    expect(toBase64Url(first.slice(0, 86))).not.toBe(toBase64Url(second.slice(0, 86)));
  });
});

describe("turning alerts on", () => {
  let owner: Person;
  beforeAll(async () => {
    owner = await person();
  });
  beforeEach(noPhones);

  it("works without an account, once the phone has taken a welcome message", async () => {
    const phone = await handset(`${FCM}stranger`);
    expect((await subscribe(phone)).status).toBe(201);
    expect(await phone.open(delivered[0]?.body as Bytes)).toMatchObject({ title: "Alerts are on", url: "/alerts" });
    expect(await storedPhones()).toEqual([{ endpoint: phone.endpoint, userId: null, events: "all" }]);
  });

  it("stores nothing when the push service refuses, or the key is not a real one", async () => {
    const phone = await handset(`${FCM}made-up`);
    answer = () => 404;
    expect((await subscribe(phone)).error?.code).toBe("push_refused");
    answer = () => 201;
    const fake = { ...phone, keys: { ...phone.keys, p256dh: "A".repeat(87) } };
    expect((await subscribe(fake)).error?.code).toBe("push_refused");
    expect(await storedPhones()).toEqual([]);
  });

  it("only accepts real browser push services", async () => {
    const bad = [
      "http://fcm.googleapis.com/x",
      "https://evil.example/x",
      "https://fcm.googleapis.com.evil.example/x",
      "https://fcm.googleapis.com:8443/x",
      "https://user@fcm.googleapis.com/x",
      "https://169.254.169.254/latest",
      "https://a.b.notify.windows.com/x",
    ];
    const { keys } = await handset(`${FCM}x`);
    for (const endpoint of bad) {
      expect((await call("/push", { method: "POST", body: { endpoint, keys } })).error?.code, endpoint).toBe("bad_endpoint");
    }
    expect(delivered).toEqual([]);
  });

  it("limits how fast one network can add phones", async () => {
    // The sign-in tests fill the real limiter. This one checks that a full one stops a stranger.
    const limiter = testEnv.RL_IP;
    const asked: string[] = [];
    testEnv.RL_IP = {
      limit: async ({ key }) => {
        asked.push(key);
        return { success: false };
      },
    };
    const { status } = await call("/push", { method: "POST", body: { endpoint: `${FCM}flood` }, ip: "192.0.2.77" });
    testEnv.RL_IP = limiter;
    expect([status, asked]).toEqual([429, ["push:192.0.2.77"]]);
  });

  it("follows the phone when someone signs in or out, without a second welcome", async () => {
    const phone = await alerted("shared");
    expect((await subscribe(phone, owner, "mine")).status).toBe(200);
    expect(await storedPhones()).toEqual([{ endpoint: phone.endpoint, userId: owner.id, events: "mine" }]);
    // The choice stays when the browser does not say.
    await subscribe(phone);
    expect(await storedPhones()).toEqual([{ endpoint: phone.endpoint, userId: null, events: "mine" }]);
    expect(delivered).toEqual([]);
  });

  it("keeps the choice when the browser changes the address", async () => {
    const old = await alerted("old-address", null, "none");
    const renewed = await handset(`${FCM}new-address`);
    const body = { endpoint: renewed.endpoint, keys: renewed.keys, replaces: old.endpoint };
    expect((await call("/push", { method: "POST", body })).status).toBe(200);
    expect(await storedPhones()).toEqual([{ endpoint: renewed.endpoint, userId: null, events: "none" }]);
    expect(await renewed.open(delivered[0]?.body as Bytes)).toMatchObject({ title: "Alerts are on" });
  });

  it("keeps a working phone as it was when new keys for it turn out to be wrong", async () => {
    const phone = await alerted("rekeyed");
    const before = await env.DB.prepare("SELECT * FROM push_subscriptions").first();
    answer = () => 403;
    expect((await subscribe(await handset(phone.endpoint))).error?.code).toBe("push_refused");
    expect(await env.DB.prepare("SELECT * FROM push_subscriptions").first()).toEqual(before);
  });

  it("has a limit for phones without an account, also for those that sign out", async () => {
    const phone = await alerted("full-house", owner);
    await env.DB.prepare(
      "INSERT INTO push_subscriptions (endpoint) WITH RECURSIVE n (i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 20000) SELECT 'https://full.example/' || i FROM n",
    ).run();
    expect((await subscribe(phone)).error?.code).toBe("alerts_full");
    expect((await subscribe(await handset(`${FCM}one-more`))).error?.code).toBe("alerts_full");
    expect((await subscribe(await handset(`${FCM}with-account`), owner)).status).toBe(201);
  });

  it("keeps the five newest phones of an account", async () => {
    const collector = await person();
    for (let i = 0; i < 8; i++) await alerted(`phone-${i}`, collector);
    expect((await storedPhones()).map((row) => row.endpoint.at(-1))).toEqual(["3", "4", "5", "6", "7"]);
  });

  it("can be turned off again, signed in or not", async () => {
    const phone = await alerted("bye");
    expect((await call("/push", { method: "DELETE", body: { endpoint: phone.endpoint } })).status).toBe(200);
    expect(await storedPhones()).toEqual([]);
  });
});

const alert = (id: number, change: Partial<LiveAlert> = {}): LiveAlert => ({ id, title: `Alert ${id}`, body: "", url: null, kind: "news", eventIds: [], ...change });

describe("pushing an alert", () => {
  beforeEach(noPhones);

  it("reaches every phone once, sealed, and forgets phones that are gone", async () => {
    const alive = await alerted("alive");
    await alerted("gone");
    answer = (url) => (url.endsWith("gone") ? 410 : 201);
    await liveHub(env).announce(alert(901, { title: "Rain on day 2", body: "Moving indoors.", url: "/map" }));
    await deliverAll();
    expect(names()).toEqual(["alive", "gone"]);
    const push = delivered.find(({ url }) => url.endsWith("alive")) as Delivered;
    expect(push.headers.get("Authorization")).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/);
    expect(push.headers.get("Content-Encoding")).toBe("aes128gcm");
    expect(new TextDecoder().decode(push.body)).not.toContain("Rain");
    expect(await alive.open(push.body)).toEqual({ id: 901, title: "Rain on day 2", body: "Moving indoors.", url: "/map" });
    expect((await storedPhones()).map((row) => row.endpoint)).toEqual([alive.endpoint]);
  });

  it("sends an empty push to a phone from before messages were sealed", async () => {
    await env.DB.prepare("INSERT INTO push_subscriptions (endpoint) VALUES (?)").bind(`${FCM}older`).run();
    await liveHub(env).announce(alert(902));
    await deliverAll();
    expect(delivered[0]?.body.length).toBe(0);
    expect(delivered[0]?.headers.has("Content-Encoding")).toBe(false);
  });

  it("delivers both when a second alert comes while the first is going out", async () => {
    await env.DB.batch(Array.from({ length: 150 }, (_, i) => env.DB.prepare("INSERT INTO push_subscriptions (endpoint) VALUES (?)").bind(`${FCM}crowd-${i}`)));
    await runInDurableObject(liveHub(env), async (instance: LiveHub) => {
      let hasSecond = false;
      answer = async () => {
        if (!hasSecond) {
          hasSecond = true;
          await instance.announce(alert(904));
        }
        return 201;
      };
      await instance.announce(alert(903));
    });
    await deliverAll();
    expect(delivered).toHaveLength(300);
    expect(new Set(names()).size).toBe(150);
    expect(await runInDurableObject(liveHub(env), async (_, state) => (await state.storage.list()).size)).toBe(0);
  });

  it("stops when the alert is taken down half way", async () => {
    await env.DB.batch(Array.from({ length: 150 }, (_, i) => env.DB.prepare("INSERT INTO push_subscriptions (endpoint) VALUES (?)").bind(`${FCM}half-${i}`)));
    await runInDurableObject(liveHub(env), async (instance: LiveHub) => {
      answer = async () => {
        await instance.withdraw(905);
        return 201;
      };
      await instance.announce(alert(905));
    });
    await deliverAll();
    expect(delivered).toHaveLength(45);
  });

  it("carries on when a push service fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await alerted("broken");
    await alerted("fine");
    answer = (url) => (url.endsWith("broken") ? 500 : 201);
    await liveHub(env).announce(alert(906));
    await deliverAll();
    expect(names()).toEqual(["broken", "fine"]);
    expect(await storedPhones()).toHaveLength(2);
  });

  it("carries on when one alert cannot be sent at all", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await alerted("patient");
    const stuck = "job:000000000001";
    await runInDurableObject(liveHub(env), (_, state) => state.storage.put(stuck, { startedAt: Date.now(), keepSeconds: 60 }));
    await liveHub(env).announce(alert(907));
    await vi.waitFor(() => expect(names()).toEqual(["patient"]));
    expect(log).toHaveBeenCalledWith("push_batch_failed", stuck, expect.any(String));
    await runInDurableObject(liveHub(env), (_, state) => state.storage.delete(stuck));
  });
});

describe("the admin's announcements", () => {
  beforeEach(noPhones);
  const inbox = async () => (await call<Announcement[]>("/alerts")).data;

  it("go to phones and open pages, with a page to open", async () => {
    const phone = await alerted("fan");
    const socket = (await liveHub(env).fetch("https://fest/live", { headers: { Upgrade: "websocket" } })).webSocket as WebSocket;
    const heard: { type: string; alert?: LiveAlert }[] = [];
    socket.addEventListener("message", ({ data }) => {
      heard.push(JSON.parse(String(data)));
    });
    socket.accept();
    const { data } = await admin.send<{ id: number }>("POST", "/admin/announcements", {
      title: "Food stalls open",
      body: "",
      url: "/map?place=shorbagh-1",
      toPhones: true,
    });
    await deliverAll();
    const shown = { id: data.id, title: "Food stalls open", body: "", url: "/map?place=shorbagh-1" };
    expect(await phone.open(delivered[0]?.body as Bytes)).toEqual(shown);
    await vi.waitFor(() => expect(heard).toEqual([{ type: "alert", alert: { ...shown, kind: "news", eventIds: [] } }]));
    socket.close();
    expect((await inbox())[0]).toMatchObject({ ...shown, kind: "news", toPhones: true });
    expect((await call<{ newestAlert: number }>("/now", { headers: { "Cache-Control": "no-cache" } })).data.newestAlert).toBe(data.id);
  });

  it("stay on the news list only, when phones are left out", async () => {
    await alerted("quiet");
    await admin.send("POST", "/admin/announcements", { title: "New photos are up", body: "", toPhones: false });
    await deliverAll();
    expect(delivered).toEqual([]);
    expect((await inbox())[0]).toMatchObject({ title: "New photos are up", toPhones: false, url: null });
  });

  it("can only link to pages on this site", async () => {
    for (const url of ["//evil.example", "https://evil.example", "javascript:alert(1)", "/\\evil.example", "map"]) {
      const { error } = await admin.send("POST", "/admin/announcements", { title: "Free tickets", body: "", url, toPhones: false });
      expect(error?.code, url).toBe("invalid_input");
    }
  });
});

describe("event starts", () => {
  const DAY = "2027-03-19";
  const at = (clock: string) => Date.parse(`${DAY}T${clock}:00+05:30`);
  const ids: string[] = [];
  const setEvent = (id: string | undefined, change: Record<string, unknown>) => admin.send("PATCH", `/admin/events/${id}`, change);
  const starts = async () => (await env.DB.prepare("SELECT title, body, url FROM announcements WHERE kind = 'start' ORDER BY id").all<Announcement>()).results;
  const saveFest = async (change: Record<string, unknown>) => admin.send("PUT", "/admin/settings", change);

  beforeEach(async () => {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM push_subscriptions"),
      env.DB.prepare("DELETE FROM announcements"),
      env.DB.prepare("DELETE FROM start_alerts"),
      // Out of the way, on a day the tests do not visit.
      env.DB.prepare("UPDATE events SET day = 7, starts_at = '03:00', ends_at = '03:30', status = 'done', notice = NULL"),
    ]);
    const { results } = await env.DB.prepare("SELECT id FROM events ORDER BY id LIMIT 6").all<{ id: string }>();
    ids.splice(0, ids.length, ...results.map((row) => row.id));
    await env.DB.prepare("UPDATE events SET day = 1, starts_at = '18:00', ends_at = '20:00', status = 'scheduled', name = 'Nritya', venue = 'Main Stage' WHERE id = ?")
      .bind(ids[0])
      .run();
    await saveFest({ startDate: DAY, startAlerts: true, alertMinutes: 10 });
  });

  it("are announced once, ten minutes before", async () => {
    const phone = await alerted("early-bird");
    await announceStarts(env, at("17:49"));
    expect(await starts()).toEqual([]);
    await Promise.all([announceStarts(env, at("17:50")), announceStarts(env, at("17:50"))]);
    await announceStarts(env, at("17:51"));
    await deliverAll();
    const shown = { title: "Nritya starts at 6 pm", body: "Main Stage", url: `/events/${ids[0]}` };
    expect(await starts()).toEqual([shown]);
    expect(delivered).toHaveLength(1);
    expect(await phone.open(delivered[0]?.body as Bytes)).toMatchObject(shown);
  });

  it("are still announced when the clock was late, but not long after", async () => {
    await announceStarts(env, at("18:06"));
    expect(await starts()).toEqual([]);
    await announceStarts(env, at("18:04"));
    expect(await starts()).toHaveLength(1);
  });

  it("are one alert when several begin together", async () => {
    await env.DB.prepare(
      "UPDATE events SET day = 1, starts_at = '18:00', ends_at = '19:00', status = 'scheduled', name = 'Quiz', venue = 'CAT Hall' WHERE id IN (?, ?, ?, ?, ?)",
    )
      .bind(...ids.slice(1))
      .run();
    await announceStarts(env, at("17:55"));
    const [only, ...others] = await starts();
    expect(others).toEqual([]);
    expect(only).toMatchObject({ title: "6 events start at 6 pm", url: "/events" });
    expect(only?.body).toMatch(/^Nritya \(Main Stage\), Quiz \(CAT Hall\), .* and 2 more$/);
  });

  it("are announced again when the event moves", async () => {
    await announceStarts(env, at("17:50"));
    await setEvent(ids[0], { startsAt: "19:30", endsAt: "21:00" });
    await announceStarts(env, at("17:51"));
    expect(await starts()).toHaveLength(1);
    await announceStarts(env, at("19:20"));
    expect((await starts()).at(-1)?.title).toBe("Nritya starts at 7:30 pm");
  });

  it("say nothing for a delayed or cancelled event, and speak up when it goes live", async () => {
    await announceStarts(env, at("17:50"));
    await setEvent(ids[0], { status: "delayed", notice: "Waiting for the rain to stop" });
    await announceStarts(env, at("17:58"));
    expect(await starts()).toHaveLength(1);
    await setEvent(ids[0], { status: "live", notice: "Now indoors" });
    await announceStarts(env, at("18:40"));
    await announceStarts(env, at("18:41"));
    expect((await starts()).slice(1)).toEqual([{ title: "Nritya has started", body: "Main Stage. Now indoors", url: `/events/${ids[0]}` }]);
    await setEvent(ids[0], { status: "cancelled", startsAt: "19:00" });
    await announceStarts(env, at("18:55"));
    expect(await starts()).toHaveLength(2);
  });

  it("are tried again a minute later when the hub did not answer", async () => {
    const hub = {
      announce: () => {
        throw new Error("the hub is away");
      },
    };
    const cutOff = { ...env, LIVE: { idFromName: () => "fest", get: () => hub } } as unknown as typeof env;
    await expect(announceStarts(cutOff, at("17:50"))).rejects.toThrow("the hub is away");
    expect(await starts()).toEqual([]);
    await announceStarts(env, at("17:51"));
    expect(await starts()).toHaveLength(1);
  });

  it("after midnight belong to the night before", async () => {
    await env.DB.prepare("UPDATE events SET starts_at = '00:30', ends_at = '02:00' WHERE id = ?").bind(ids[0]).run();
    await announceStarts(env, at("00:20"));
    expect(await starts()).toEqual([]);
    await announceStarts(env, Date.parse("2027-03-20T00:20:00+05:30"));
    expect(await starts()).toMatchObject([{ title: "Nritya starts at 12:30 am" }]);
  });

  it("do not repeat when an announced event goes live on time", async () => {
    await announceStarts(env, at("17:50"));
    await setEvent(ids[0], { status: "live" });
    await announceStarts(env, at("18:01"));
    expect(await starts()).toHaveLength(1);
  });

  it("wait for dates, and can be switched off", async () => {
    await saveFest({ startDate: null });
    await announceStarts(env, at("17:50"));
    await saveFest({ startDate: DAY, startAlerts: false });
    await announceStarts(env, at("17:50"));
    expect(await starts()).toEqual([]);
    await saveFest({ startAlerts: true, alertMinutes: 30 });
    await announceStarts(env, at("17:31"));
    expect(await starts()).toHaveLength(1);
  });

  it("reach only the phones that want them", async () => {
    const [player, watcher] = [await person(), await person()];
    const squad = crypto.randomUUID();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO squads (id, name, code, leader_id, created_at) VALUES (?, 'Early birds', 'ABC123', ?, 0)").bind(squad, player.id),
      env.DB.prepare("INSERT INTO entries (event_id, squad_id, member_ids, created_at) VALUES (?, ?, ?, 0)").bind(ids[0], squad, JSON.stringify([player.id])),
    ]);
    await alerted("all");
    await alerted("mine-entered", player, "mine");
    await alerted("mine-watching", watcher, "mine");
    await alerted("mine-signed-out", null, "mine");
    await alerted("none", null, "none");
    delivered = [];
    await announceStarts(env, at("17:50"));
    await deliverAll();
    expect(names()).toEqual(["all", "mine-entered"]);
    delivered = [];
    await admin.send("POST", "/admin/announcements", { title: "News is for everyone", body: "", toPhones: true });
    await deliverAll();
    expect(names()).toEqual(["all", "mine-entered", "mine-signed-out", "mine-watching", "none"]);
  });

  it("are in the inbox and not in the news on the home page", async () => {
    await announceStarts(env, at("17:50"));
    const fresh = { headers: { "Cache-Control": "no-cache" } };
    expect((await call<Announcement[]>("/alerts", fresh)).data).toMatchObject([{ kind: "start", title: "Nritya starts at 6 pm" }]);
    expect((await call<{ announcements: Announcement[] }>("/now", fresh)).data.announcements).toEqual([]);
  });
});

// Last, because this also ends every session in this file.
describe("after the fest", () => {
  it("forgets every phone 90 days later", async () => {
    await alerted("last-year");
    const settings = await getSettings(env);
    await saveSettings(env, { ...settings, startDate: "2027-03-19", days: 3 });
    await tidy(env, Date.parse("2027-06-22"));
    await saveSettings(env, settings);
    expect(await storedPhones()).toEqual([]);
  });
});
