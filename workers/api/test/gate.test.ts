import { env } from "cloudflare:workers";
import { type CrewBundle, fromBase64Url, type PassView, type ScanOutcome, STEP_SECONDS, verifyQr } from "@bitotsav/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { hmac } from "../src/lib/crypto.ts";
import { newBand } from "../src/lib/gate.ts";
import { getSettings, saveSettings } from "../src/lib/settings.ts";
import { type Person, person, phone, scan, withPass } from "./helpers.ts";

let crew: Person;
let admin: Person;
beforeAll(async () => {
  crew = await person({ role: "crew" });
  admin = await person({ role: "admin" });
});

const setFest = async (patch: Parameters<typeof saveSettings>[1] extends infer S ? Partial<S> : never) => saveSettings(env, { ...(await getSettings(env)), ...patch });

describe("getting a pass", () => {
  it("needs a finished profile and a valid phone key", async () => {
    const blank = await person({ isBit: false, hasProfile: false });
    const { key } = await phone();
    expect((await blank.send("POST", "/pass", { deviceKey: key })).error?.code).toBe("profile_needed");
    const ready = await person();
    expect((await ready.send("POST", "/pass", { deviceKey: "A".repeat(44) })).error?.code).toBe("bad_device");
    expect((await ready.send("POST", "/pass", { deviceKey: "short" })).status).toBe(422);
  });

  it("gives one pass per person, however many times they tap", async () => {
    const someone = await person();
    const { key } = await phone();
    const replies = await Promise.all(Array.from({ length: 5 }, () => someone.send<PassView>("POST", "/pass", { deviceKey: key })));
    expect(new Set(replies.map((reply) => reply.data.id)).size).toBe(1);
  });

  it("gives residents on the roster a night pass and everyone else a day pass", async () => {
    const resident = await person();
    await env.DB.prepare("INSERT INTO roster (email_hash) VALUES (?)")
      .bind(await hmac(env, "roster", resident.email))
      .run();
    expect((await withPass(resident)).pass.tier).toBe("night");
    expect((await withPass(await person())).pass.tier).toBe("day");
  });

  it("does not give visitors a night pass, even when their email is on the roster", async () => {
    const visitor = await person({ isBit: false });
    await env.DB.prepare("INSERT INTO roster (email_hash) VALUES (?)")
      .bind(await hmac(env, "roster", visitor.email))
      .run();
    expect((await withPass(visitor)).pass.tier).toBe("day");
    expect((await visitor.send("POST", "/pass/night")).error?.code).toBe("residents_only");
  });

  it("puts visitors past the cap on the waitlist, exactly, when many arrive at once", async () => {
    const taken = await env.DB.prepare("SELECT COUNT(*) AS n FROM passes p JOIN users u ON u.id = p.user_id WHERE u.is_bit = 0 AND p.status = 'active'").first<{
      n: number;
    }>();
    await setFest({ visitorCap: (taken?.n ?? 0) + 3 });
    const visitors = await Promise.all(Array.from({ length: 8 }, () => person({ isBit: false })));
    const replies = await Promise.all(visitors.map(async (visitor) => visitor.send<PassView>("POST", "/pass", { deviceKey: (await phone()).key })));
    expect(replies.filter((reply) => reply.data.status === "active")).toHaveLength(3);
    const waiting = replies.find((reply) => reply.data.status === "waitlist");
    expect(waiting?.data.cert).toBeNull();
    await setFest({ visitorCap: 3000 });
  });

  it("respects the open and closed switches", async () => {
    await setFest({ visitorsOpen: false });
    const visitor = await person({ isBit: false });
    expect((await visitor.send("POST", "/pass", { deviceKey: (await phone()).key })).error?.code).toBe("visitors_closed");
    await setFest({ visitorsOpen: true, passesOpen: false });
    expect((await (await person()).send("POST", "/pass", { deviceKey: (await phone()).key })).error?.code).toBe("passes_closed");
    await setFest({ passesOpen: true });
  });

  it("only gives the certificate to the phone that holds the key", async () => {
    const someone = await person();
    await withPass(someone);
    const other = await phone();
    expect((await someone.get<{ pass: PassView }>("/pass")).data.pass.cert).toBeNull();
    expect((await someone.get<{ pass: PassView }>(`/pass?device=${other.key}`)).data.pass.cert).toBeNull();
  });
});

describe("the gate", () => {
  it("admits once, then says already inside, then lets them out and in again", async () => {
    const { qr } = await withPass(await person({ name: "Asha Kumari" }));
    expect((await scan(crew, { payload: await qr() })).data).toMatchObject({ result: "admit", name: "Asha Kumari", tier: "day" });
    expect((await scan(crew, { payload: await qr() })).data.result).toBe("already_inside");
    expect((await scan(crew, { payload: await qr(), direction: "out" })).data.result).toBe("exit");
    expect((await scan(crew, { payload: await qr(), direction: "out" })).data.result).toBe("not_inside");
    expect((await scan(crew, { payload: await qr() })).data.result).toBe("admit");
  });

  it("admits exactly one when ten gates scan the same pass at the same moment", async () => {
    const { qr } = await withPass(await person());
    const payload = await qr();
    const replies = await Promise.all(Array.from({ length: 10 }, () => scan(crew, { payload })));
    expect(replies.filter((reply) => reply.data.result === "admit")).toHaveLength(1);
    expect(replies.filter((reply) => reply.data.result === "already_inside")).toHaveLength(9);
  });

  it("answers a retried request the same way without counting it twice", async () => {
    const { qr } = await withPass(await person());
    const request = { id: crypto.randomUUID(), payload: await qr() };
    expect((await scan(crew, request)).data.result).toBe("admit");
    expect((await scan(crew, request)).data.result).toBe("admit");
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM scans WHERE id = ?").bind(request.id).first<{ n: number }>();
    expect(count?.n).toBe(1);
  });

  it("does not reveal another crew member's scan to someone who reuses its id", async () => {
    const { qr } = await withPass(await person());
    const id = crypto.randomUUID();
    await scan(crew, { id, payload: await qr() });
    const stranger = await person({ role: "crew" });
    expect((await scan(stranger, { id, method: "code", payload: "00000000" })).data).toMatchObject({ result: "unreadable", name: null });
  });

  it("keeps day passes out of the arena", async () => {
    const day = await withPass(await person());
    const night = await withPass(await person(), "night");
    expect((await scan(crew, { payload: await day.qr(), zone: "arena" })).data.result).toBe("wrong_tier");
    expect((await scan(crew, { payload: await night.qr(), zone: "arena" })).data.result).toBe("admit");
  });

  it("rejects screenshots, tampering and other people's codes", async () => {
    const { device, pass } = await withPass(await person());
    const old = await device.qr(pass.cert as string, Date.now() - 4 * STEP_SECONDS * 1000);
    expect((await scan(crew, { payload: old })).data.result).toBe("stale");
    // A thief with the certificate but not the phone cannot sign the live part.
    const thief = await phone();
    expect((await scan(crew, { payload: await thief.qr(pass.cert as string) })).data.result).toBe("forged");
    const good = await device.qr(pass.cert as string);
    const flipped = good.slice(0, 40) + (good[40] === "A" ? "B" : "A") + good.slice(41);
    expect(["forged", "unreadable"]).toContain((await scan(crew, { payload: flipped })).data.result);
    expect((await scan(crew, { payload: "https://example.com" })).data.result).toBe("unreadable");
    expect((await scan(crew, { payload: "x".repeat(701) })).status).toBe(422);
  });

  it("stops working on the old phone once the pass moves", async () => {
    const someone = await person();
    const first = await withPass(someone);
    const second = await phone();
    const moved = await someone.send<PassView>("POST", "/pass/device", { deviceKey: second.key });
    expect(moved.data.epoch).toBe(2);
    expect((await scan(crew, { payload: await first.qr() })).data.result).toBe("replaced");
    expect((await scan(crew, { payload: await second.qr(moved.data.cert as string) })).data.result).toBe("admit");
  });

  it("limits how often a pass can hop between phones", async () => {
    const someone = await person();
    await withPass(someone);
    const statuses = [];
    for (let i = 0; i < 5; i++) statuses.push((await someone.send("POST", "/pass/device", { deviceKey: (await phone()).key })).status);
    expect(statuses).toEqual([200, 200, 200, 200, 429]);
  });

  it("turns revoked passes away and lets restored ones in", async () => {
    const someone = await person();
    const { pass, device, qr } = await withPass(someone);
    await admin.send("PATCH", `/admin/passes/${pass.id}`, { status: "revoked" });
    expect((await scan(crew, { method: "code", payload: pass.id })).data.result).toBe("revoked");
    expect((await scan(crew, { payload: await qr() })).data.result).toBe("replaced");
    await admin.send("PATCH", `/admin/passes/${pass.id}`, { status: "active" });
    const { data } = await someone.get<{ pass: PassView }>(`/pass?device=${device.key}`);
    expect((await scan(crew, { payload: await device.qr(data.pass.cert as string) })).data.result).toBe("admit");
  });

  it("takes a typed code however it is written, and refuses unknown ones", async () => {
    const { pass } = await withPass(await person());
    const typed = `${pass.id.slice(0, 4)} - ${pass.id.slice(4)}`.toLowerCase();
    expect((await scan(crew, { method: "code", payload: typed })).data.result).toBe("admit");
    expect((await scan(crew, { method: "code", payload: "00000000" })).data.result).toBe("unknown");
    expect((await scan(crew, { method: "code", payload: "nope" })).status).toBe(422);
  });

  it("links a printed wristband once and refuses home-made ones", async () => {
    const [first, second] = [await withPass(await person()), await withPass(await person())];
    const band = await newBand(env);
    expect((await crew.send("POST", "/crew/band", { passId: first.pass.id, band })).status).toBe(200);
    expect((await scan(crew, { method: "band", payload: band })).data).toMatchObject({ result: "admit", passId: first.pass.id });
    expect((await crew.send("POST", "/crew/band", { passId: second.pass.id, band })).error?.code).toBe("band_used");
    const fake = `${band.slice(0, -1)}${band.endsWith("0") ? "1" : "0"}`;
    expect((await crew.send("POST", "/crew/band", { passId: second.pass.id, band: fake })).error?.code).toBe("bad_band");
    expect((await scan(crew, { method: "band", payload: fake })).data.result).toBe("forged");
    expect((await scan(crew, { method: "band", payload: await newBand(env) })).data.result).toBe("unknown");
  });
});

describe("the gate without a network", () => {
  it("can verify a pass with nothing but the downloaded bundle", async () => {
    const { qr, pass } = await withPass(await person());
    const { data } = await crew.get<CrewBundle>("/crew/bundle");
    const options = { serverPublicKey: fromBase64Url(data.publicKey) as Uint8Array, nowMs: Date.now(), epochs: data.epochs };
    expect(verifyQr(await qr(), { ...options, revoked: new Set(data.revoked) })).toMatchObject({ ok: true, cert: { passId: pass.id } });
    expect(data.names[pass.id]).toBeTruthy();
    expect(JSON.stringify(data)).not.toMatch(/@|phone|college/);
  });

  it("records queued scans in time order and flags a pass used at two dead gates", async () => {
    const { pass } = await withPass(await person({ name: "Two Gates" }));
    const now = Date.now();
    const queued = (at: number, direction = "in") => ({ id: crypto.randomUUID(), zone: "campus", direction, method: "qr", passId: pass.id, at });
    const { data } = await crew.send<ScanOutcome[]>("POST", "/crew/sync", { scans: [queued(now - 1000, "out"), queued(now - 3000), queued(now - 2000)] });
    expect(data.map((outcome) => outcome.result)).toEqual(["admit", "already_inside", "exit"]);
    const overview = await admin.get<{ conflicts: { passId: string; name: string }[] }>("/admin/overview");
    expect(overview.data.conflicts.filter((row) => row.passId === pass.id)).toMatchObject([{ name: "Two Gates" }]);
  });

  it("can send the same queue twice without harm", async () => {
    const { pass } = await withPass(await person());
    const scans = [{ id: crypto.randomUUID(), zone: "campus", direction: "in", method: "code", passId: pass.id, at: Date.now() - 1000 }];
    const first = await crew.send<ScanOutcome[]>("POST", "/crew/sync", { scans });
    const again = await crew.send<ScanOutcome[]>("POST", "/crew/sync", { scans });
    expect([first.data[0]?.result, again.data[0]?.result]).toEqual(["admit", "admit"]);
  });

  it("does not believe times from the future or the distant past", async () => {
    const { pass } = await withPass(await person());
    const id = crypto.randomUUID();
    await crew.send("POST", "/crew/sync", { scans: [{ id, zone: "campus", direction: "in", method: "qr", passId: pass.id, at: Date.now() + 9e9 }] });
    const row = await env.DB.prepare("SELECT at FROM scans WHERE id = ?").bind(id).first<{ at: number }>();
    expect(row?.at).toBeLessThanOrEqual(Date.now());
  });
});

describe("who may use the gate", () => {
  it("keeps attendees and signed-out people out of every crew route", async () => {
    const someone = await person();
    for (const [method, path] of [
      ["GET", "/crew/bundle"],
      ["POST", "/crew/scan"],
      ["POST", "/crew/sync"],
      ["POST", "/crew/band"],
      ["GET", "/crew/stats"],
      ["GET", "/crew/live"],
    ] as const) {
      expect((await someone.send(method, path, method === "POST" ? {} : undefined)).status, path).toBe(403);
    }
  });

  it("counts who is inside", async () => {
    const before = (await crew.get<{ inside: { campus: number } }>("/crew/stats")).data.inside.campus;
    const { qr } = await withPass(await person());
    await scan(crew, { payload: await qr() });
    const { data } = await crew.get<{ inside: { campus: number }; recent: Record<string, number> }>("/crew/stats");
    expect(data.inside.campus).toBe(before + 1);
    expect(data.recent.admit).toBeGreaterThan(0);
  });
});
