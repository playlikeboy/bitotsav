import { env } from "cloudflare:workers";
import { type GameBoard, istDay, type Me, type SquadView } from "@bitotsav/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { call, type Person, person } from "./helpers.ts";

const DAY_MS = 86_400_000;
const today = () => istDay(Date.now());
const yesterday = () => istDay(Date.now() - DAY_MS);

const score = (who: Person, game: string, points: number, { day = today(), xp = 0 } = {}) =>
  env.DB.prepare("INSERT INTO scores (user_id, game, day, points, xp) VALUES (?, ?, ?, ?, ?)").bind(who.id, game, day, points, xp).run();
const stamp = (who: Person, placeId: string, at: number) => env.DB.prepare("INSERT INTO stamps (user_id, place_id, at) VALUES (?, ?, ?)").bind(who.id, placeId, at).run();

/** Many players at once, each with a different score. They never sign in, so they need no session. */
const crowdOf = (count: number) => {
  const numbers = JSON.stringify(Array.from({ length: count }, (_, i) => i));
  return env.DB.batch([
    env.DB.prepare(
      "INSERT INTO users (id, email, name, is_bit, role, created_at) SELECT 'crowd-' || value, 'crowd-' || value || '@example.com', 'Player ' || value, 0, 'attendee', 0 FROM json_each(?)",
    ).bind(numbers),
    env.DB.prepare("INSERT INTO scores (user_id, game, day, points, xp) SELECT 'crowd-' || value, 'where', ?, 400 - value, 0 FROM json_each(?)").bind(today(), numbers),
  ]);
};

/** Asks for a copy that is not kept, as a changed database row says nothing to the cache. */
const board = async (game: string, { span = "fest", who }: { span?: string; who?: Person } = {}) =>
  (await call<GameBoard>(`/play/boards/${game}?span=${span}`, { cookie: who?.cookie, headers: { "Cache-Control": "no-cache" } })).data;
const lines = ({ rows }: GameBoard) => rows.map((row) => [row.place, row.name, row.score]);

beforeEach(async () => {
  await env.DB.batch(["scores", "stamps"].map((table) => env.DB.prepare(`DELETE FROM ${table}`)));
});

describe("how people appear", () => {
  it("is a first name and one initial until they choose otherwise", async () => {
    const asha = await person({ name: "Asha Devi Kumari" });
    expect((await asha.get<Me>("/auth/me")).data.shown).toBe("short");
    await score(asha, "where", 480);
    expect((await board("where")).rows).toEqual([{ place: 1, name: "Asha K.", detail: null, score: 480, best: null, isYou: false }]);
  });

  it("follows their choice at once, also for old scores", async () => {
    const asha = await person({ name: "Asha Devi Kumari" });
    const { data: squad } = await asha.send<SquadView>("POST", "/squad", { name: `Palash ${asha.id.slice(0, 6)}` });
    await score(asha, "where", 480, { day: yesterday() });
    const first = async () => (await call<GameBoard>("/play/boards/where")).data.rows[0];
    expect((await asha.send<Me>("PUT", "/me/shown", { shown: "name" })).data.shown).toBe("name");
    expect(await first()).toMatchObject({ name: "Asha Devi Kumari", detail: null });
    await asha.send("PUT", "/me/shown", { shown: "all" });
    expect(await first()).toMatchObject({ name: "Asha Devi Kumari", detail: `BIT Mesra, ${squad.name}` });
    await asha.send("PUT", "/me/shown", { shown: "short" });
    expect(await first()).toMatchObject({ name: "Asha K.", detail: null });
  });

  it("can still change once a pass has locked the profile, and refuses anything else", async () => {
    const asha = await person();
    for (const shown of ["everything", "", null, 1]) expect((await asha.send("PUT", "/me/shown", { shown })).status).toBe(422);
    expect((await call("/me/shown", { method: "PUT", body: { shown: "all" } })).status).toBe(401);
    expect((await asha.get<Me>("/auth/me")).data.shown).toBe("short");
  });

  it("never gives away an email, phone number, roll number or id", async () => {
    const people = await Promise.all(["Asha Kumari", "Bo Tudu"].map((name) => person({ name })));
    for (const who of people) {
      await who.send("PUT", "/me/shown", { shown: "all" });
      await score(who, "where", 100, { xp: 10 });
      await score(who, "dhol", 3);
      await stamp(who, "gp-birla", Date.now());
    }
    for (const game of ["all", "dhol", "where", "stamps"]) {
      const text = JSON.stringify(await board(game, { who: people[0] as Person }));
      expect(text).toContain("Asha Kumari");
      for (const who of people) for (const secret of [who.id, who.email]) expect(text, game).not.toContain(secret);
      expect(text, game).not.toMatch(/9876543210|BTECH|@/);
    }
  });
});

describe("places", () => {
  it("are shared by people with the same score, and the next one is skipped", async () => {
    const people = await Promise.all(["Ana A", "Bo B", "Cy C", "Di D"].map((name) => person({ name })));
    const points = [500, 400, 400, 90];
    for (const [i, who] of people.entries()) await score(who, "where", points[i] as number);
    const { rows, players } = await board("where");
    expect(rows.map((row) => [row.place, row.score])).toEqual([
      [1, 500],
      [2, 400],
      [2, 400],
      [4, 90],
    ]);
    expect(players).toBe(4);
  });

  it("show your own when you are far below the last row", async () => {
    await crowdOf(52);
    const late = await person({ name: "Late Comer" });
    await score(late, "where", 5);
    const mine = await board("where", { who: late });
    expect(mine.rows).toHaveLength(50);
    expect(mine.rows.some((row) => row.isYou)).toBe(false);
    expect(mine.you).toEqual({ place: 53, name: "Late C.", detail: null, score: 5, best: null, isYou: true });
    expect(mine.players).toBe(53);
    expect((await board("where")).you).toBeNull();
  });

  it("are fresh for you while everyone else waits for the kept copy", async () => {
    const [ana, bo] = [await person({ name: "Ana A" }), await person({ name: "Bo B" })];
    await score(ana, "where", 300);
    await board("where");
    await score(bo, "where", 450);
    const read = async (who: Person) => (await who.get<GameBoard>("/play/boards/where")).data;
    expect(lines(await read(bo))).toEqual([
      [1, "Bo B.", 450],
      [2, "Ana A.", 300],
    ]);
    expect(lines(await read(ana))).toEqual([[1, "Ana A.", 300]]);
  });
});

describe("each game", () => {
  it("counts today or the whole fest", async () => {
    const [ana, bo] = [await person({ name: "Ana A" }), await person({ name: "Bo B" })];
    await score(ana, "where", 300, { day: yesterday() });
    await score(ana, "where", 100);
    await score(bo, "where", 350);
    expect(lines(await board("where", { span: "today" }))).toEqual([
      [1, "Bo B.", 350],
      [2, "Ana A.", 100],
    ]);
    expect(lines(await board("where"))).toEqual([
      [1, "Ana A.", 400],
      [2, "Bo B.", 350],
    ]);
    // Anything unknown means the whole fest.
    expect(lines(await board("where", { span: "'; DROP TABLE scores" }))).toHaveLength(2);
  });

  it("settles Dhol ties by the best battle", async () => {
    const [ana, bo, cy] = [await person({ name: "Ana A" }), await person({ name: "Bo B" }), await person({ name: "Cy C" })];
    for (const [who, points, best] of [
      [ana, 7, 120],
      [bo, 7, 260],
      [cy, 0, 280],
    ] as const) {
      await score(who, "dhol", points);
      await score(who, "dhol-best", best);
    }
    const { rows } = await board("dhol");
    expect(rows.map((row) => [row.place, row.name, row.score, row.best])).toEqual([
      [1, "Bo B.", 7, 260],
      [2, "Ana A.", 7, 120],
    ]);
  });

  it("puts whoever finished the trail first on top", async () => {
    const [ana, bo] = [await person({ name: "Ana A" }), await person({ name: "Bo B" })];
    const now = Date.now();
    for (const [i, placeId] of ["gp-birla", "lh-1-2"].entries()) {
      await stamp(ana, placeId, now - 1000 + i);
      await stamp(bo, placeId, now - 9000 + i);
    }
    await stamp(ana, "ncc-ground", now - DAY_MS);
    expect(lines(await board("stamps"))).toEqual([
      [1, "Ana A.", 3],
      [2, "Bo B.", 2],
    ]);
    expect(lines(await board("stamps", { span: "today" }))).toEqual([
      [1, "Bo B.", 2],
      [2, "Ana A.", 2],
    ]);
  });

  it("adds up the same XP that people see on their own page", async () => {
    const ana = await person({ name: "Ana A" });
    await score(ana, "where", 500, { xp: 50 });
    await score(ana, "dhol", 9, { xp: 20 });
    await score(ana, "dhol-best", 200);
    await stamp(ana, "gp-birla", Date.now());
    const { you } = await board("all", { who: ana });
    expect(you?.score).toBe(80);
    expect((await ana.get<Me>("/auth/me")).data.xp).toBe(80);
  });

  it("answers for real boards only, and forgets deleted accounts", async () => {
    expect((await call("/play/boards/__proto__")).error?.code).toBe("no_board");
    const ana = await person({ name: "Ana A" });
    await score(ana, "where", 10);
    expect((await board("where")).rows).toHaveLength(1);
    await ana.send("DELETE", "/me");
    expect((await call<GameBoard>("/play/boards/where")).data.rows).toHaveLength(0);
  });
});
