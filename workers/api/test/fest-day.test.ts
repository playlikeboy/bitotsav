import { env } from "cloudflare:workers";
import { type CrewBundle, gateDayStart, type Me, type PassView, type ScanOutcome, type SquadView } from "@bitotsav/shared";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { newBand } from "../src/lib/gate.ts";
import { getSettings, saveSettings } from "../src/lib/settings.ts";
import { ACTIVE_VISITORS } from "../src/lib/waitlist.ts";
import { type Person, person, phone, scan, withPass } from "./helpers.ts";

let crew: Person;
let admin: Person;
beforeAll(async () => {
  crew = await person({ role: "crew" });
  admin = await person({ role: "admin" });
});
afterEach(() => {
  vi.useRealTimers();
});

const presence = (passId: string) =>
  env.DB.prepare("SELECT inside, changed_at FROM presence WHERE pass_id = ? AND zone = 'campus'").bind(passId).first<{ inside: number; changed_at: number }>();
const queued = (passId: string, at: number, direction: "in" | "out" = "in") => ({ id: crypto.randomUUID(), zone: "campus", direction, method: "qr", passId, at });
const sync = (...scans: ReturnType<typeof queued>[]) => crew.send<ScanOutcome[]>("POST", "/crew/sync", { scans });
const byCode = (passId: string, direction: "in" | "out" = "in") => scan(crew, { method: "code", payload: passId, direction });
const signInAgain = async (email: string) => {
  const again = await person({ isBit: email.endsWith("bitmesra.ac.in") });
  await env.DB.prepare("UPDATE users SET email = ? WHERE id = ?").bind(email, again.id).run();
  return again;
};

describe("a new gate day", () => {
  it("lets someone back in who left last night without a scan", async () => {
    const holder = await person();
    const { pass } = await withPass(holder);
    expect((await byCode(pass.id)).data.result).toBe("admit");
    expect((await byCode(pass.id)).data.result).toBe("already_inside");
    const lastNight = gateDayStart(Date.now()) - 60_000;
    await env.DB.prepare("UPDATE presence SET changed_at = ? WHERE pass_id = ?").bind(lastNight, pass.id).run();
    expect((await holder.get<{ pass: PassView }>("/pass")).data.pass.inside).toEqual([]);
    expect((await byCode(pass.id, "out")).data.result).toBe("not_inside");
    expect((await byCode(pass.id)).data.result).toBe("admit");
  });

  it("does not count last night's crowd today", async () => {
    const inside = async () => (await crew.get<{ inside: { campus: number } }>("/crew/stats")).data.inside.campus;
    const { pass } = await withPass(await person());
    const before = await inside();
    await byCode(pass.id);
    expect(await inside()).toBe(before + 1);
    await env.DB.prepare("UPDATE presence SET changed_at = ? WHERE pass_id = ?")
      .bind(gateDayStart(Date.now()) - 1, pass.id)
      .run();
    expect(await inside()).toBe(before);
  });
});

describe("scans that arrive late", () => {
  it("never undo a newer scan", async () => {
    const { pass } = await withPass(await person());
    await byCode(pass.id);
    await byCode(pass.id, "out");
    const newest = await presence(pass.id);
    await sync(queued(pass.id, Date.now() - 30 * 60_000));
    expect(await presence(pass.id)).toEqual(newest);
    expect(newest?.inside).toBe(0);
  });

  it("follow what happened at a dead gate even when the server would have refused", async () => {
    const { pass } = await withPass(await person());
    // Gate day time, so a run just after 5 am does not split the scans over two days.
    const now = Math.max(Date.now(), gateDayStart(Date.now()) + 10_000);
    await sync(queued(pass.id, now - 9000));
    const second = await sync(queued(pass.id, now - 5000));
    expect(second.data[0]?.result).toBe("already_inside");
    expect((await presence(pass.id))?.changed_at).toBeGreaterThanOrEqual(now - 5000);
    // Out with nobody scanned in: they have still left.
    const other = await withPass(await person());
    expect((await sync(queued(other.pass.id, now - 4000, "out"))).data[0]?.result).toBe("not_inside");
    expect((await presence(other.pass.id))?.inside).toBe(0);
  });
});

describe("the list for gates without a signal", () => {
  it("knows every active pass by a short name and nothing more", async () => {
    const { pass } = await withPass(await person({ name: "Asha Devi Kumari" }));
    const { data } = await crew.get<CrewBundle>("/crew/bundle");
    expect(data.names[pass.id]).toBe("Asha K.");
    expect(JSON.stringify(data)).not.toContain("Devi");
  });

  it("matches a wristband only with its signature", async () => {
    const { pass } = await withPass(await person());
    const band = await newBand(env);
    await crew.send("POST", "/crew/band", { passId: pass.id, band });
    const { data } = await crew.get<CrewBundle>("/crew/bundle");
    const [, id = "", signature = ""] = band.split(":");
    expect(data.bands[`${id}:${signature}`]).toBe(pass.id);
    expect(data.bands[id]).toBeUndefined();
  });
});

describe("deleting an account with a pass", () => {
  it("leaves the pass dead at every gate and blocks a second one for a few days", async () => {
    const holder = await person();
    const { pass, qr } = await withPass(holder);
    const payload = await qr();
    expect((await holder.send("DELETE", "/me")).status).toBe(200);
    expect((await scan(crew, { payload })).data.result).toBe("unknown");
    expect((await crew.get<CrewBundle>("/crew/bundle")).data.revoked).toContain(pass.id);

    const again = await signInAgain(holder.email);
    const { key } = await phone();
    expect((await again.send("POST", "/pass", { deviceKey: key })).error?.code).toBe("deleted_recently");
    await env.DB.prepare("UPDATE voided SET at = at - ? WHERE pass_id = ?")
      .bind(4 * 86_400_000 + 1, pass.id)
      .run();
    expect((await again.send("POST", "/pass", { deviceKey: key })).status).toBe(201);
  });

  it("is refused while the pass is cancelled, so a cancelled pass stays cancelled", async () => {
    const holder = await person();
    const { pass } = await withPass(holder);
    await admin.send("PATCH", `/admin/passes/${pass.id}`, { status: "revoked" });
    expect((await holder.send("DELETE", "/me")).error?.code).toBe("pass_cancelled");
    expect((await holder.get<Me>("/auth/me")).data.id).toBe(holder.id);
  });
});

describe("the name on a pass", () => {
  const details = { phone: "9876543210", roll: "BTECH/10001/23" };

  it("cannot be changed by its owner, though the phone number can", async () => {
    const holder = await person({ name: "Asha Kumari" });
    expect((await holder.get<Me>("/auth/me")).data.hasPass).toBe(false);
    await withPass(holder);
    expect((await holder.get<Me>("/auth/me")).data.hasPass).toBe(true);
    expect((await holder.send("PUT", "/me", { ...details, name: "Someone Else" })).error?.code).toBe("pass_made");
    expect((await holder.send("PUT", "/me", { ...details, name: "Asha Kumari", roll: "BTECH/99999/23" })).error?.code).toBe("pass_made");
    expect((await holder.send<Me>("PUT", "/me", { ...details, name: "Asha Kumari", phone: "9123456780" })).data.phone).toBe("9123456780");
  });

  it("is fixed by an admin, which replaces the code signed with the old one", async () => {
    const holder = await person({ name: "Asha Kumarri" });
    const { device, qr } = await withPass(holder);
    const old = await qr();
    expect((await admin.send("PATCH", `/admin/people/${holder.id}`, { name: "Asha Kumari" })).status).toBe(200);
    expect((await scan(crew, { payload: old })).data.result).toBe("replaced");
    const { data } = await holder.get<{ pass: PassView }>(`/pass?device=${device.key}`);
    expect((await scan(crew, { payload: await device.qr(data.pass.cert as string) })).data).toMatchObject({ result: "admit", name: "Asha Kumari" });
    expect((await admin.send("PATCH", `/admin/people/${holder.id}`, {})).error?.code).toBe("nothing_changed");
    expect((await holder.send("PATCH", `/admin/people/${holder.id}`, { name: "Me Again" })).status).toBe(403);
  });
});

describe("the waitlist", () => {
  it("moves up in order when a place opens, and nobody new jumps it", async () => {
    const active = await env.DB.prepare(ACTIVE_VISITORS).first<number>("COUNT(*)");
    await saveSettings(env, { ...(await getSettings(env)), visitorCap: (active ?? 0) + 1 });
    const visitors: Person[] = [];
    const passes: PassView[] = [];
    for (let i = 0; i < 4; i++) {
      const visitor = await person({ isBit: false });
      visitors.push(visitor);
      passes.push((await visitor.send<PassView>("POST", "/pass", { deviceKey: (await phone()).key })).data);
      await env.DB.prepare("UPDATE passes SET created_at = ? WHERE id = ?")
        .bind(Date.now() + i, passes[i]?.id)
        .run();
    }
    const statuses = async () => {
      const replies = await Promise.all(visitors.slice(1).map((visitor) => visitor.get<{ pass: PassView }>("/pass")));
      return replies.map((reply) => reply.data.pass.status);
    };
    expect(passes.map((pass) => pass.status)).toEqual(["active", "waitlist", "waitlist", "waitlist"]);
    await visitors[0]?.send("DELETE", "/me");
    expect(await statuses()).toEqual(["active", "waitlist", "waitlist"]);
    await admin.send("PATCH", `/admin/passes/${passes[1]?.id}`, { status: "revoked" });
    expect(await statuses()).toEqual(["revoked", "active", "waitlist"]);
    await admin.send("PUT", "/admin/settings", { visitorCap: 3000 });
    expect(await statuses()).toEqual(["revoked", "active", "active"]);
  });
});

describe("events that are over", () => {
  it("no longer hold people in a squad", async () => {
    const [leader, member] = [await person(), await person()];
    const { data: squad } = await leader.send<SquadView>("POST", "/squad", { name: `Free ${leader.id.slice(0, 8)}` });
    await member.send("POST", "/squad/join", { code: squad.code });
    const event = await env.DB.prepare("SELECT id FROM events WHERE status = 'scheduled' AND team_min <= 2 AND team_max >= 2 LIMIT 1").first<{ id: string }>();
    expect((await leader.send("PUT", `/squad/events/${event?.id}`, { memberIds: [leader.id, member.id] })).status).toBe(200);
    expect((await member.send("DELETE", `/squad/members/${member.id}`)).error?.code).toBe("in_event");
    expect((await member.send("DELETE", "/me")).error?.code).toBe("in_event");
    await admin.send("PATCH", `/admin/events/${event?.id}`, { status: "cancelled" });
    expect((await member.send("DELETE", `/squad/members/${member.id}`)).status).toBe(200);
    await admin.send("PATCH", `/admin/events/${event?.id}`, { status: "scheduled" });
  });
});

describe("shared answers", () => {
  it("are kept for a moment, but an admin's change shows at once", async () => {
    const read = async () => (await crew.get<{ announcements: { title: string }[] }>("/now")).data.announcements[0]?.title;
    await read();
    await env.DB.prepare("INSERT INTO announcements (title, body, created_at) VALUES ('Behind the cache', '', 1)").run();
    expect(await read()).not.toBe("Behind the cache");
    await admin.send("POST", "/admin/announcements", { title: "Rain at Upper Lawn", body: "", urgent: false });
    expect(await read()).toBe("Rain at Upper Lawn");
  });
});
