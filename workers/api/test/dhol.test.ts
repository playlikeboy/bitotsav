import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DHOL, type DholResult, type DholServerMessage, type DholState, type DholTop, type GameBoard, type SquadView } from "@bitotsav/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DholRoom } from "../src/do/dhol.ts";
import { call, type Person, person, raw } from "./helpers.ts";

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
  const top = () => seen.findLast((message): message is DholTop => message.type === "top")?.top;
  const result = () => seen.findLast((message): message is DholResult => message.type === "result");
  const side = () => seen.find((message) => message.type === "you")?.side;
  return { socket, seen, state, top, result, side, closed };
}
type Seat = Awaited<ReturnType<typeof open>>;

const room = () => env.DHOL.get(env.DHOL.idFromName("arena"));
const phase = (seat: Seat, wanted: string) => vi.waitFor(() => expect(seat.state()?.phase).toBe(wanted));
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Real time: the room measures how fast people drum. */
async function drum(forMs: number, hands: readonly (readonly [Seat, number])[]) {
  const started = Date.now();
  while (Date.now() - started < forMs) {
    for (const [seat, taps] of hands) seat.socket.send(String(taps));
    await pause(250);
  }
}

const xpOf = async (who: Person) => (await who.get<{ xp: number }>("/auth/me")).data.xp;

/** Empties the room and plays the battle out, so it cannot leak into the next test. */
afterEach(async () => {
  await runInDurableObject(room(), (_: DholRoom, state) => {
    for (const socket of state.getWebSockets()) socket.close(1000);
  });
  while (await runDurableObjectAlarm(room()));
});

describe("the room", () => {
  it("needs a signed-in player and a socket", async () => {
    expect((await call("/play/dhol")).status).toBe(426);
    expect((await raw("/api/play/dhol", { headers: { Upgrade: "websocket" } })).status).toBe(401);
  });

  it("gives an account one seat", async () => {
    const someone = await person();
    const first = await open(someone);
    await open(someone);
    await vi.waitFor(() => expect(first.closed).toEqual([4001]));
  });

  it("shrugs off junk messages", async () => {
    const seat = await open(await person());
    for (const junk of ["", "NaN", "-5", "1e9", "{}", "x".repeat(5000)]) seat.socket.send(junk);
    seat.socket.send(new Uint8Array([1, 2, 3]));
    await vi.waitFor(() => expect(seat.state()).toBeDefined());
    expect(seat.closed).toEqual([]);
  });
});

describe("a battle", () => {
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
    await drum(2200, [[first, 3]]);

    await runDurableObjectAlarm(room());
    await phase(first, "result");
    expect(first.state()?.winner).toBe(first.side());
    await vi.waitFor(async () => expect(await xpOf(ana)).toBe(DHOL.winXp));
    expect(await xpOf(bo)).toBe(0);
    // The rival tapped too little to count as beaten, so there is XP and no board point.
    expect(first.result()).toMatchObject({ place: 1, drummers: 2, points: 0 });
    // The drumming above is in real time, so a busy machine needs more than the usual five seconds.
  }, 20_000);

  it("shows the drummers the way each of them chose, and scores the rivals they beat", async () => {
    const [ana, bo, cy] = [
      await person({ name: "Ana Maria Kujur" }),
      await person({ name: "Bo Prakash Tudu" }),
      await person({ name: "Cy Lal Hembrom", isBit: false, college: "XISS Ranchi" }),
    ];
    const { data: squad } = await cy.send<SquadView>("POST", "/squad", { name: "Sal Drummers" });
    expect((await cy.send("PUT", "/me/shown", { shown: "all" })).status).toBe(200);
    await ana.send("PUT", "/me/shown", { shown: "name" });
    const forged = encodeURIComponent(JSON.stringify({ name: "Head Judge", detail: "Trust me" }));
    const screen = await open(undefined, { "X-Who": forged });
    // Sides fill in turn: Ana and Cy on one, Bo on the other.
    const [first, second, third] = [await open(ana, { "X-Who": forged }), await open(bo, { "X-Who": forged, "X-User": ana.id }), await open(cy)];
    await vi.waitFor(() => expect([first.side(), second.side(), third.side()]).toEqual(["haldi", "geru", "haldi"]));
    await runDurableObjectAlarm(room());
    await phase(first, "play");

    await drum(1300, [
      [first, 3],
      [second, 2],
      [third, 3],
    ]);
    await vi.waitFor(() => expect(screen.top()?.haldi).toHaveLength(2));
    expect(screen.top()?.haldi).toContainEqual({ name: "Ana Maria Kujur", detail: null, taps: expect.any(Number) });
    expect(screen.top()?.haldi).toContainEqual({ name: "Cy Lal Hembrom", detail: `XISS Ranchi, ${squad.name}`, taps: expect.any(Number) });
    expect(screen.top()?.geru[0]?.name).toBe("Bo T.");

    // Hiding a name works in the middle of a battle.
    await cy.send("PUT", "/me/shown", { shown: "short" });
    await vi.waitFor(() => expect(screen.top()?.haldi.map((drummer) => drummer.name)).toContain("Cy H."));
    expect(JSON.stringify(screen.top())).not.toContain("XISS");
    await drum(1500, [
      [first, 3],
      [second, 2],
      [third, 3],
    ]);

    await runDurableObjectAlarm(room());
    await phase(first, "result");
    await vi.waitFor(() => expect(third.result()).toBeDefined());
    expect(first.result()).toMatchObject({ drummers: 3, points: 1 });
    expect(second.result()).toMatchObject({ place: 3, drummers: 3, points: 0 });
    expect(screen.result()).toBeUndefined();

    await vi.waitFor(async () => expect((await ana.get<GameBoard>("/play/boards/dhol")).data.you).toMatchObject({ score: 1, best: first.result()?.taps }));
    // Losing gives no points, so Bo is not on the board.
    expect((await bo.get<GameBoard>("/play/boards/dhol")).data.you).toBeNull();
    expect([await xpOf(ana), await xpOf(bo), await xpOf(cy)]).toEqual([10, 0, 10]);
    const best = await env.DB.prepare("SELECT points, xp FROM scores WHERE user_id = ? AND game = 'dhol-best'").bind(bo.id).first();
    expect(best).toEqual({ points: second.result()?.taps, xp: 0 });

    const everything = JSON.stringify([screen, first, second, third].map((seat) => seat.seen));
    for (const secret of [ana, bo, cy].flatMap((who) => [who.id, who.email, "9876543210", "BTECH/10001"])) expect(everything).not.toContain(secret);
    expect(everything).not.toMatch(/Head Judge|Prakash/);
  }, 25_000);

  it("puts someone who lost the signal back on their side, with their name", async () => {
    const [ana, bo] = [await person(), await person({ name: "Bo Tudu" })];
    const [first, second] = [await open(ana), await open(bo)];
    await phase(first, "lobby");
    await runDurableObjectAlarm(room());
    await phase(second, "play");
    second.socket.send("4");
    await vi.waitFor(() => expect(first.top()?.[second.side() ?? "geru"]).toMatchObject([{ name: "Bo T.", taps: 4 }]));
    second.socket.close(1000);
    first.socket.close(1000);
    const back = await open(bo);
    await vi.waitFor(() => expect(back.top()?.[second.side() ?? "geru"]).toMatchObject([{ name: "Bo T.", taps: 4 }]));
    expect(back.side()).toBe(second.side());
  }, 15_000);
});
