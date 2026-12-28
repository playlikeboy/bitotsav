import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { cluesFor, DHOL, type DholServerMessage, type DholState, findPlace } from "@bitotsav/shared";
import { describe, expect, it, vi } from "vitest";
import type { DholRoom } from "../src/do/dhol.ts";
import { call, type Person, person, raw } from "./helpers.ts";

const answers = () => cluesFor(Date.now()).map((clue) => ({ clueId: clue.id, at: findPlace(clue.placeId)?.at }));

describe("Where in BIT", () => {
  it("shows the clues but never the answers", async () => {
    const reply = await call<{ clues: object[] }>("/play/where");
    expect(reply.data.clues).toHaveLength(5);
    expect(JSON.stringify(reply.data)).not.toContain("placeId");
  });

  it("scores a perfect round once a day and shows short names only", async () => {
    const someone = await person({ name: "Asha Devi Kumari" });
    const first = await someone.send<{ total: number }>("POST", "/play/where", { guesses: answers() });
    expect(first.data.total).toBe(500);
    expect((await someone.send("POST", "/play/where", { guesses: answers() })).error?.code).toBe("played");
    const { data } = await someone.get<{ played: number; board: { name: string }[] }>("/play/where");
    expect(data.played).toBe(500);
    expect(data.board.map((row) => row.name)).toContain("Asha K.");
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

async function open(who?: Person, headers: Record<string, string> = {}) {
  const response = await raw(`/api/play/dhol${who ? "" : "?watch=1"}`, { cookie: who?.cookie, headers: { Upgrade: "websocket", ...headers } });
  const socket = response.webSocket;
  if (!socket) throw new Error(`No socket: ${response.status}`);
  const seen: DholServerMessage[] = [];
  const closed: number[] = [];
  socket.addEventListener("message", (event) => {
    seen.push(JSON.parse(event.data as string));
  });
  socket.addEventListener("close", (event) => {
    closed.push(event.code);
  });
  socket.accept();
  const state = () => seen.findLast((message): message is DholState => message.type === "state");
  const side = () => seen.find((message) => message.type === "you")?.side;
  return { socket, state, side, closed };
}

describe("Dhol battle", () => {
  const room = () => env.DHOL.get(env.DHOL.idFromName("arena"));
  const phase = (seat: Awaited<ReturnType<typeof open>>, wanted: string) => vi.waitFor(() => expect(seat.state()?.phase).toBe(wanted));

  it("needs a signed-in player and a socket", async () => {
    expect((await call("/play/dhol")).status).toBe(426);
    expect((await raw("/api/play/dhol", { headers: { Upgrade: "websocket" } })).status).toBe(401);
  });

  it("balances sides, caps auto-clickers, picks a winner and pays XP", async () => {
    const [ana, bo] = [await person(), await person()];
    const screen = await open(undefined, { "X-User": ana.id });
    const [first, second] = [await open(ana), await open(bo)];
    await phase(first, "lobby");
    await vi.waitFor(() => expect(new Set([first.side(), second.side()])).toEqual(new Set(["haldi", "geru"])));
    // The big screen watches. It is not a player, even when it claims to be one.
    expect(screen.side()).toBeUndefined();
    expect(first.state()?.players).toEqual({ haldi: 1, geru: 1 });

    await runDurableObjectAlarm(room());
    await phase(first, "play");
    // A script claims 9,000 taps at once. A person drums for two seconds.
    for (let i = 0; i < 9; i++) second.socket.send("999");
    await vi.waitFor(() => expect(first.state()?.taps[second.side() ?? "geru"]).toBeGreaterThan(0));
    expect(first.state()?.taps[second.side() ?? "geru"]).toBeLessThanOrEqual(DHOL.maxTapsPerSecond);
    const started = Date.now();
    while (Date.now() - started < 2200) {
      first.socket.send("3");
      await new Promise((resolve) => setTimeout(resolve, 250));
    }

    await runDurableObjectAlarm(room());
    await phase(first, "result");
    expect(first.state()?.winner).toBe(first.side());
    await vi.waitFor(async () => expect((await ana.get<{ xp: number }>("/auth/me")).data.xp).toBe(DHOL.winXp));
    expect((await bo.get<{ xp: number }>("/auth/me")).data.xp).toBe(0);
    for (const seat of [first, second, screen]) seat.socket.close(1000);
    await runInDurableObject(room(), (_: DholRoom, state) => state.storage.deleteAlarm());
    // The drumming above is in real time, so a busy machine needs more than the usual five seconds.
  }, 15_000);

  it("gives an account one seat", async () => {
    const someone = await person();
    const first = await open(someone);
    const second = await open(someone);
    await vi.waitFor(() => expect(first.closed).toEqual([4001]));
    second.socket.close(1000);
  });

  it("shrugs off junk messages", async () => {
    const seat = await open(await person());
    for (const junk of ["", "NaN", "-5", "1e9", "{}", "x".repeat(5000)]) seat.socket.send(junk);
    seat.socket.send(new Uint8Array([1, 2, 3]));
    await vi.waitFor(() => expect(seat.state()).toBeDefined());
    expect(seat.closed).toEqual([]);
    seat.socket.close(1000);
  });
});
