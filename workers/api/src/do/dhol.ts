import { DurableObject } from "cloudflare:workers";
import {
  type Appearance,
  DHOL,
  type DholPhase,
  type DholResult,
  type DholServerMessage,
  type DholSide,
  type DholState,
  type DholTop,
  istDay,
  rank,
  ropePosition,
  shownAs,
} from "@bitotsav/shared";
import type { Env } from "../env.ts";

const WATCHER = "watcher";
/** `userId` is null for the big screen, which watches without playing. */
interface Seat {
  userId: string | null;
  side: DholSide;
  who: Appearance;
}
interface Tapper {
  side: DholSide;
  who: Appearance;
  allowance: number;
  countedAt: number;
  taps: number;
}

const MIN_PLAYERS = 2;
const MIN_TAPS_FOR_XP = 20;
const MAX_DAILY_XP = 50;
const MAX_PLAYERS = 1000;
const MAX_WATCHERS = 300;
const JOIN_NEWS_MS = 300;
const TOP_SHOWN = 5;
/** Names go out about once a second. The rope moves five times faster. */
const TICKS_PER_TOP = 5;

/** The Worker writes this header. `withoutInternal` drops any copy a browser sends. */
const readWho = (header: string | null): Appearance =>
  header ? (JSON.parse(decodeURIComponent(header)) as Appearance) : shownAs({ name: null, college: null, squad: null, shown: "short" });

/** Tug of war with drums. The server counts taps, caps the speed and moves the rope. */
export class DholRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  private phase: DholPhase = "waiting";
  private endsAt = 0;
  private winner: DholState["winner"] = null;
  private taps: Record<DholSide, number> = { haldi: 0, geru: 0 };
  private tappers = new Map<string, Tapper>();
  private results = new Map<string, DholResult>();
  private ticks = 0;
  private sentTop = "";
  private ticker: ReturnType<typeof setInterval> | undefined;
  private joinNews: ReturnType<typeof setTimeout> | undefined;

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response(null, { status: 426 });
    const userId = request.headers.get("X-User");
    // One seat per account: opening a second tab moves you there.
    if (userId) for (const old of this.ctx.getWebSockets(userId)) this.drop(old, 4001, "Opened somewhere else");

    const players = this.players();
    const seated = players.haldi + players.geru;
    const isFull = userId ? seated >= MAX_PLAYERS : this.ctx.getWebSockets(WATCHER).length >= MAX_WATCHERS;
    if (isFull) return new Response(null, { status: 503 });
    // Someone who lost the signal in the middle of a battle comes back to the side they drummed for.
    const formerSide = userId && this.phase === "play" ? this.tappers.get(userId)?.side : undefined;
    const side: DholSide = formerSide ?? (players.haldi <= players.geru ? "haldi" : "geru");

    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [userId ?? WATCHER]);
    server.serializeAttachment({ userId, side, who: readWho(request.headers.get("X-Who")) } satisfies Seat);
    if (userId) this.send(server, { type: "you", side });
    await this.maybeStart();
    this.send(server, this.state());
    if (this.phase === "play" || this.phase === "result") this.send(server, this.top());
    const result = userId && this.phase === "result" ? this.results.get(userId) : undefined;
    if (result) this.send(server, result);
    this.tellJoined();
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Someone changed how they appear. It counts from now on, also in the battle that is running. */
  rename(userId: string, who: Appearance): void {
    for (const socket of this.ctx.getWebSockets(userId)) {
      socket.serializeAttachment({ ...(socket.deserializeAttachment() as Seat), who } satisfies Seat);
    }
    const tapper = this.tappers.get(userId);
    if (!tapper) return;
    this.tappers.set(userId, { ...tapper, who });
    if (this.phase === "play" || this.phase === "result") this.sendTop();
  }

  override webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer) {
    const seat = socket.deserializeAttachment() as Seat | null;
    const count = typeof raw === "string" && raw.length < 5 ? Number(raw) : Number.NaN;
    if (!seat?.userId || this.phase !== "play" || !Number.isInteger(count) || count < 1) return;

    const now = Date.now();
    const tapper = this.tappers.get(seat.userId) ?? { side: seat.side, who: seat.who, allowance: DHOL.burst, countedAt: now, taps: 0 };
    const refill = ((now - tapper.countedAt) / 1000) * DHOL.maxTapsPerSecond;
    const allowance = Math.min(DHOL.maxTapsPerSecond, tapper.allowance + refill);
    const counted = Math.min(count, Math.floor(allowance));
    this.tappers.set(seat.userId, { ...tapper, allowance: allowance - counted, countedAt: now, taps: tapper.taps + counted });
    this.taps = { ...this.taps, [seat.side]: this.taps[seat.side] + counted };
  }

  override webSocketClose(socket: WebSocket) {
    this.drop(socket, 1000, "Bye");
    this.tellJoined();
  }

  override async alarm() {
    if (this.phase === "lobby") await this.enter("play", DHOL.playMs);
    else if (this.phase === "play") await this.finish();
    else {
      this.phase = "waiting";
      await this.maybeStart();
      this.broadcast();
    }
  }

  private async maybeStart() {
    const players = this.players();
    if (this.phase === "waiting" && players.haldi + players.geru >= MIN_PLAYERS) await this.enter("lobby", DHOL.lobbyMs);
  }

  private async enter(phase: DholPhase, durationMs: number) {
    clearInterval(this.ticker);
    if (phase === "lobby") {
      this.taps = { haldi: 0, geru: 0 };
      this.tappers = new Map();
      this.results = new Map();
      this.sentTop = "";
      this.winner = null;
    }
    this.phase = phase;
    this.endsAt = Date.now() + durationMs;
    if (phase === "play") this.ticker = setInterval(() => this.tick(), DHOL.tickMs);
    await this.ctx.storage.setAlarm(this.endsAt);
    this.broadcast();
  }

  private tick() {
    this.broadcast();
    this.ticks += 1;
    if (this.ticks % TICKS_PER_TOP === 0) this.sendTop();
  }

  private async finish() {
    const rope = ropePosition(this.taps, this.players());
    this.winner = rope === 0 ? "draw" : rope < 0 ? "haldi" : "geru";
    const players = this.players();
    const hasRivals = players.haldi > 0 && players.geru > 0;
    const drummers = hasRivals ? [...this.tappers].filter(([, tapper]) => tapper.taps >= MIN_TAPS_FOR_XP) : [];
    const isBeaten = ({ side }: Tapper) => this.winner !== "draw" && side !== this.winner;
    const beaten = drummers.filter(([, tapper]) => isBeaten(tapper)).length;
    const winners = drummers.filter(([, tapper]) => tapper.side === this.winner).map(([userId]) => userId);
    this.results = this.makeResults(new Set(winners), beaten);

    await this.enter("result", DHOL.resultMs);
    this.sendTop();
    for (const [userId, result] of this.results) for (const socket of this.ctx.getWebSockets(userId)) this.send(socket, result);
    const isHere = (userId: string) => this.ctx.getWebSockets(userId).some((socket) => socket.readyState === WebSocket.OPEN);
    await this.reward(winners.filter(isHere), beaten, drummers);
  }

  private makeResults(winners: ReadonlySet<string>, beaten: number): Map<string, DholResult> {
    const placed = rank([...this.tappers].map(([userId, { taps }]) => ({ userId, score: taps, tieBreak: 0 })).filter(({ score }) => score > 0));
    return new Map(
      placed.map(({ userId, score, place }) => [userId, { type: "result", taps: score, place, drummers: placed.length, points: winners.has(userId) ? beaten : 0 }]),
    );
  }

  /** Two statements whatever the size of the crowd. People who deleted their account drop out in the join. */
  private async reward(winners: readonly string[], beaten: number, drummers: readonly (readonly [string, Tapper])[]) {
    if (!drummers.length) return;
    const day = istDay(Date.now());
    const bests = drummers.map(([userId, { taps }]) => [userId, taps]);
    try {
      await this.env.DB.batch([
        this.env.DB.prepare(
          `INSERT INTO scores (user_id, game, day, points, xp)
           SELECT u.id, 'dhol', ?2, ?3, ?4 FROM json_each(?1) w JOIN users u ON u.id = w.value WHERE true
           ON CONFLICT (user_id, game, day) DO UPDATE SET points = points + excluded.points, xp = MIN(?5, xp + excluded.xp)`,
        ).bind(JSON.stringify(winners), day, beaten, DHOL.winXp, MAX_DAILY_XP),
        // Kept as its own game with no XP, so it only settles ties on the board.
        this.env.DB.prepare(
          `INSERT INTO scores (user_id, game, day, points, xp)
           SELECT u.id, 'dhol-best', ?2, json_extract(b.value, '$[1]'), 0 FROM json_each(?1) b JOIN users u ON u.id = json_extract(b.value, '$[0]') WHERE true
           ON CONFLICT (user_id, game, day) DO UPDATE SET points = MAX(points, excluded.points)`,
        ).bind(JSON.stringify(bests), day),
      ]);
    } catch (error) {
      console.error("dhol_reward_failed", (error as Error).message);
    }
  }

  private players(): Record<DholSide, number> {
    const seats = this.ctx
      .getWebSockets()
      .filter((socket) => socket.readyState === WebSocket.OPEN)
      .map((socket) => socket.deserializeAttachment() as Seat | null)
      .filter((seat) => seat?.userId);
    const haldi = seats.filter((seat) => seat?.side === "haldi").length;
    return { haldi, geru: seats.length - haldi };
  }

  /** People arrive in bursts, so the head count goes out once for all of them. */
  private tellJoined() {
    this.joinNews ??= setTimeout(() => {
      this.joinNews = undefined;
      this.broadcast();
    }, JOIN_NEWS_MS);
  }

  private state(): DholState {
    const players = this.players();
    return {
      type: "state",
      phase: this.phase,
      endsAt: this.endsAt,
      now: Date.now(),
      rope: ropePosition(this.taps, players),
      players,
      taps: this.taps,
      winner: this.winner,
    };
  }

  private top(): DholTop {
    const fastest = (side: DholSide) =>
      [...this.tappers.values()]
        .filter((tapper) => tapper.side === side && tapper.taps > 0)
        .toSorted((a, b) => b.taps - a.taps)
        .slice(0, TOP_SHOWN)
        .map(({ who, taps }) => ({ ...who, taps }));
    return { type: "top", top: { haldi: fastest("haldi"), geru: fastest("geru") } };
  }

  private sendTop() {
    const text = JSON.stringify(this.top());
    if (text === this.sentTop) return;
    this.sentTop = text;
    this.sendToAll(text);
  }

  private broadcast() {
    this.sendToAll(JSON.stringify(this.state()));
  }

  private sendToAll(text: string) {
    for (const socket of this.ctx.getWebSockets()) this.sendText(socket, text);
  }

  private send(socket: WebSocket, message: DholServerMessage) {
    this.sendText(socket, JSON.stringify(message));
  }

  private sendText(socket: WebSocket, text: string) {
    try {
      socket.send(text);
    } catch {
      // The socket closed between listing and sending; webSocketClose tidies up.
    }
  }

  private drop(socket: WebSocket, code: number, reason: string) {
    try {
      socket.close(code, reason);
    } catch {
      // Already closed.
    }
  }
}

export const dholRoom = (env: Env): DurableObjectStub<DholRoom> => env.DHOL.get(env.DHOL.idFromName("arena"));
