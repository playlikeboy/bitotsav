import { cluesFor, findPlace } from "@bitotsav/shared";
import { describe, expect, it } from "vitest";
import { call, person } from "./helpers.ts";

const answers = () => cluesFor(Date.now()).map((clue) => ({ clueId: clue.id, at: findPlace(clue.placeId)?.at }));

describe("Where in BIT", () => {
  it("shows the clues but never the answers", async () => {
    const reply = await call<{ clues: object[] }>("/play/where");
    expect(reply.data.clues).toHaveLength(5);
    expect(JSON.stringify(reply.data)).not.toContain("placeId");
  });

  it("scores a perfect round once a day", async () => {
    const someone = await person();
    const first = await someone.send<{ total: number }>("POST", "/play/where", { guesses: answers() });
    expect(first.data.total).toBe(500);
    expect((await someone.send("POST", "/play/where", { guesses: answers() })).error?.code).toBe("played");
    expect((await someone.get<{ played: number }>("/play/where")).data.played).toBe(500);
    expect((await someone.get<{ xp: number }>("/auth/me")).data.xp).toBe(50);
  });

  it("refuses partial, repeated and out-of-range guesses", async () => {
    const someone = await person();
    const good = answers();
    expect((await someone.send("POST", "/play/where", { guesses: good.slice(0, 4) })).error?.code).toBe("incomplete");
    expect((await someone.send("POST", "/play/where", { guesses: good.map(() => good[0]) })).error?.code).toBe("incomplete");
    expect((await someone.send("POST", "/play/where", { guesses: [{ clueId: "c01", at: [-1, 1e9] }] })).status).toBe(422);
    expect((await call("/play/where", { method: "POST", body: { guesses: good } })).status).toBe(401);
  });
});

describe("the stamp trail", () => {
  it("collects a printed stamp once and refuses invented ones", async () => {
    const admin = await person({ role: "admin" });
    const { data: stamps } = await admin.get<{ id: string; url: string }[]>("/admin/print/stamps");
    const printed = stamps[0] as { id: string; url: string };
    const code = decodeURIComponent(new URL(printed.url).pathname.replace("/s/", ""));
    const someone = await person();
    expect((await someone.send("POST", "/play/stamps", { code })).data).toEqual({ placeId: printed.id, isNew: true });
    expect((await someone.send("POST", "/play/stamps", { code })).data).toEqual({ placeId: printed.id, isNew: false });
    expect((await someone.send("POST", "/play/stamps", { code: `${stamps[1]?.id}.${code.split(".")[1]}` })).error?.code).toBe("bad_stamp");
    expect((await someone.get<{ collected: object }>("/play/stamps")).data.collected).toHaveProperty(printed.id);
    expect((await someone.get<{ xp: number }>("/auth/me")).data.xp).toBe(10);
  });
});
