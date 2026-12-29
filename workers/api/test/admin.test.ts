import { env } from "cloudflare:workers";
import type { FestEvent, PassView, SquadView } from "@bitotsav/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { call, type Person, person, withPass } from "./helpers.ts";

let admin: Person;
let solo: FestEvent[];
beforeAll(async () => {
  admin = await person({ role: "admin" });
  const { data } = await call<FestEvent[]>("/events");
  solo = data.filter((event) => event.teamMin === 1 && event.points);
});

describe("who may administer", () => {
  it("refuses attendees, crew and signed-out people on every route", async () => {
    const outsiders = [await person(), await person({ role: "crew" })];
    const routes = [
      ["GET", "/admin/settings"],
      ["PUT", "/admin/settings"],
      ["GET", "/admin/overview"],
      ["GET", "/admin/people"],
      ["PATCH", "/admin/people/x"],
      ["PATCH", "/admin/passes/x"],
      ["POST", "/admin/roster"],
      ["PATCH", "/admin/events/x"],
      ["GET", "/admin/events/x/entries"],
      ["PUT", "/admin/events/x/results"],
      ["POST", "/admin/announcements"],
      ["DELETE", "/admin/announcements/1"],
      ["POST", "/admin/print/bands"],
      ["GET", "/admin/print/stamps"],
      ["GET", "/admin/audit"],
    ] as const;
    for (const [method, path] of routes) {
      const body = method === "GET" ? undefined : {};
      for (const outsider of outsiders) expect((await outsider.send(method, path, body)).status, `${method} ${path}`).toBe(403);
      expect((await call(path, { method, body })).status, `${method} ${path}`).toBe(401);
    }
  });

  it("changes roles, leaves a trail, and stops admins demoting themselves", async () => {
    const someone = await person();
    expect((await admin.send("PATCH", `/admin/people/${someone.id}`, { role: "crew" })).status).toBe(200);
    expect((await someone.get("/crew/stats")).status).toBe(200);
    expect((await admin.send("PATCH", `/admin/people/${admin.id}`, { role: "attendee" })).error?.code).toBe("own_role");
    const { data } = await admin.get<{ action: string; target: string; actor: string }[]>("/admin/audit");
    expect(data[0]).toMatchObject({ action: "person.set", target: someone.id, actor: admin.email });
  });
});

describe("the admin list", () => {
  it("ignores an admin role that only the database knows about", async () => {
    const intruder = await person();
    await env.DB.prepare("UPDATE users SET role = 'admin' WHERE id = ?").bind(intruder.id).run();
    expect((await intruder.get("/admin/overview")).status).toBe(403);
    expect((await intruder.get("/crew/stats")).status).toBe(403);
    expect((await intruder.get<{ role: string }>("/auth/me")).data.role).toBe("attendee");
    const { data } = await admin.get<{ id: string; role: string }[]>(`/admin/people?q=${encodeURIComponent(intruder.email)}`);
    expect(data).toMatchObject([{ id: intruder.id, role: "attendee" }]);
  });

  it("lets a listed address in whatever the database says", async () => {
    await env.DB.prepare("UPDATE users SET role = 'attendee' WHERE id = ?").bind(admin.id).run();
    expect((await admin.get("/admin/overview")).status).toBe(200);
  });

  it("never lets an admin make another admin", async () => {
    const someone = await person();
    expect((await admin.send("PATCH", `/admin/people/${someone.id}`, { role: "admin" })).status).toBe(422);
    expect((await someone.get("/admin/overview")).status).toBe(403);
  });
});

describe("people and passes", () => {
  it("finds people by part of a name and treats wildcards as plain text", async () => {
    const someone = await person({ name: "Zubeida 100% Real" });
    expect((await admin.get<{ id: string }[]>("/admin/people?q=zubeida")).data.map((row) => row.id)).toContain(someone.id);
    expect((await admin.get<{ id: string }[]>("/admin/people?q=100%25")).data).toHaveLength(1);
    expect((await admin.get<unknown[]>("/admin/people?q=%25_%25'%20OR%201=1--")).data).toHaveLength(0);
  });

  it("filters by night requests and ignores unknown filters", async () => {
    const someone = await person();
    await withPass(someone);
    await someone.send("POST", "/pass/night");
    expect((await admin.get<{ id: string }[]>("/admin/people?filter=night")).data.map((row) => row.id)).toContain(someone.id);
    expect((await admin.get("/admin/people?filter=__proto__")).status).toBe(200);
  });

  it("approves a night request", async () => {
    const someone = await person();
    const { pass, device } = await withPass(someone);
    await someone.send("POST", "/pass/night");
    await admin.send("PATCH", `/admin/passes/${pass.id}`, { tier: "night" });
    const { data } = await someone.get<{ pass: PassView }>(`/pass?device=${device.key}`);
    expect(data.pass).toMatchObject({ tier: "night", nightRequested: false, epoch: 2 });
  });

  it("upgrades existing passes when the hostel roster arrives, and never stores the emails", async () => {
    const someone = await person();
    const { device } = await withPass(someone);
    const { data } = await admin.send<{ added: number }>("POST", "/admin/roster", { emails: [someone.email.toUpperCase(), "later@bitmesra.ac.in"] });
    expect(data.added).toBe(2);
    expect((await someone.get<{ pass: PassView }>(`/pass?device=${device.key}`)).data.pass.tier).toBe("night");
    const { results } = await env.DB.prepare("SELECT email_hash FROM roster").all<{ email_hash: string }>();
    expect(results.some((row) => row.email_hash.includes("@"))).toBe(false);
  });
});

describe("events and results", () => {
  const enter = async (event: FestEvent, name: string, playerName?: string) => {
    const leader = await person(playerName ? { name: playerName } : {});
    const { data } = await leader.send<SquadView>("POST", "/squad", { name });
    await leader.send("PUT", `/squad/events/${event.id}`, { memberIds: [leader.id] });
    return { leader, squad: data };
  };

  it("edits an event and refuses places that are not on the map", async () => {
    const event = solo[0] as FestEvent;
    const { data } = await admin.send<FestEvent>("PATCH", `/admin/events/${event.id}`, { status: "delayed", notice: "Starts at 18:30", startsAt: "18:30" });
    expect(data).toMatchObject({ status: "delayed", notice: "Starts at 18:30", startsAt: "18:30" });
    expect((await admin.send("PATCH", `/admin/events/${event.id}`, { placeId: "atlantis" })).error?.code).toBe("no_place");
    expect((await admin.send("PATCH", `/admin/events/${event.id}`, {})).error?.code).toBe("nothing_changed");
    expect((await admin.send("PATCH", `/admin/events/${event.id}`, { startsAt: "25:00" })).status).toBe(422);
    expect((await admin.send("PATCH", "/admin/events/nope", { status: "live" })).status).toBe(404);
  });

  it("scores results by place and ranks squads", async () => {
    const event = solo[1] as FestEvent;
    const [gold, silver] = [await enter(event, "Gold squad"), await enter(event, "Silver squad")];
    const places = [
      { position: 1, squadId: gold.squad.id },
      { position: 2, squadId: silver.squad.id },
    ];
    expect((await admin.send("PUT", `/admin/events/${event.id}/results`, { places })).status).toBe(200);
    const { data } = await call<{ squads: { name: string; points: number; wins: number }[] }>("/leaderboard");
    expect(data.squads.find((row) => row.name === "Gold squad")).toMatchObject({ points: event.points?.[0], wins: 1 });
    expect(data.squads.find((row) => row.name === "Silver squad")?.points).toBe(event.points?.[1]);
    const late = await person();
    await late.send("POST", "/squad", { name: "Late squad" });
    expect((await late.send("PUT", `/squad/events/${event.id}`, { memberIds: [late.id] })).error?.code).toBe("event_closed");
    expect((await gold.leader.send("DELETE", `/squad/members/${gold.leader.id}`)).error?.code).toBe("has_points");
  });

  it("refuses doubled places and squads that never entered", async () => {
    const event = solo[2] as FestEvent;
    const { squad } = await enter(event, "Honest squad");
    const put = (places: unknown) => admin.send("PUT", `/admin/events/${event.id}/results`, { places });
    expect(
      (
        await put([
          { position: 1, squadId: squad.id },
          { position: 2, squadId: squad.id },
        ])
      ).error?.code,
    ).toBe("duplicate_place");
    expect((await put([{ position: 1, squadId: "ghost" }])).error?.code).toBe("not_entered");
  });

  it("exports entries as a spreadsheet that cannot run formulas", async () => {
    const event = solo[3] as FestEvent;
    await enter(event, "=HYPERLINK(1)", '@SUM(1+1) "x"');
    const reply = await admin.get(`/admin/events/${event.id}/entries?format=csv`);
    const text = await reply.response.text();
    expect(reply.headers.get("Content-Disposition")).toContain("attachment");
    expect(text).toContain(`"'=HYPERLINK(1)"`);
    expect(text).toContain(`"'@SUM(1+1) ""x"""`);
  });
});

describe("announcements, settings and printing", () => {
  it("publishes and removes an announcement", async () => {
    await admin.send("POST", "/admin/announcements", { title: "Rain on day 2", body: "Moving indoors.", urgent: false });
    const { data } = await call<{ announcements: { id: number; title: string }[] }>("/now");
    expect(data.announcements[0]?.title).toBe("Rain on day 2");
    await admin.send("DELETE", `/admin/announcements/${data.announcements[0]?.id}`);
    expect((await call<{ announcements: unknown[] }>("/now")).data.announcements).toHaveLength(0);
  });

  it("saves some settings without touching the rest, and hides the caps from the public", async () => {
    await admin.send("PUT", "/admin/settings", { startDate: "2027-03-19" });
    await admin.send("PUT", "/admin/settings", { arenaCapacity: 4000 });
    expect((await admin.get("/admin/settings")).data).toMatchObject({ startDate: "2027-03-19", arenaCapacity: 4000 });
    const { settings } = (await call<{ settings: object }>("/now")).data;
    expect(settings).not.toHaveProperty("visitorCap");
    expect(settings).not.toHaveProperty("arenaCapacity");
    expect((await admin.send("PUT", "/admin/settings", { startDate: "someday" })).status).toBe(422);
  });

  it("prints a sensible number of unique wristbands", async () => {
    const { data } = await admin.send<string[]>("POST", "/admin/print/bands?count=99999");
    expect(new Set(data).size).toBe(200);
    expect((await admin.send<string[]>("POST", "/admin/print/bands?count=-4")).data).toHaveLength(1);
  });
});
