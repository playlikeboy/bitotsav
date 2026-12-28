import { DurableObject } from "cloudflare:workers";
import { DHOL, type DholPhase, type DholServerMessage, type DholSide, type DholState, istDay, ropePosition } from "@bitotsav/shared";
import type { Env } from "../env.ts";

const WATCHER = "watcher";
/** `userId` is null for the big screen, which watches without playing. */
interface Seat {
  userId: string | null;
  side: DholSide;
}
interface Tapper {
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
    const side: DholSide = players.haldi <= players.geru ? "haldi" : "geru";

    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [userId ?? WATCHER]);
    server.serializeAttachment({ userId, side } satisfies Seat);
    if (userId) this.send(server, { type: "you", side });
    await this.maybeStart();
    this.send(server, this.state());
    this.tellJoined();
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer) {
    const seat = socket.deserializeAttachment() as Seat | null;
    const count = typeof raw === "string" && raw.length < 5 ? Number(raw) : Number.NaN;
    if (!seat?.userId || this.phase !== "play" || !Number.isInteger(count) || count < 1) return;

    const now = Date.now();
    const tapper = this.tappers.get(seat.userId) ?? { allowance: DHOL.burst, countedAt: now, taps: 0 };
    const refill = ((now - tapper.countedAt) / 1000) * DHOL.maxTapsPerSecond;
    const allowance = Math.min(DHOL.maxTapsPerSecond, tapper.allowance + refill);
    const counted = Math.min(count, Math.floor(allowance));
    this.tappers.set(seat.userId, { allowance: allowance - counted, countedAt: now, taps: tapper.taps + counted });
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
      this.winner = null;
    }
    this.phase = phase;
    this.endsAt = Date.now() + durationMs;
    if (phase === "play") this.ticker = setInterval(() => this.broadcast(), DHOL.tickMs);
    await this.ctx.storage.setAlarm(this.endsAt);
    this.broadcast();
  }

  private async finish() {
    const rope = ropePosition(this.taps, this.players());
    this.winner = rope === 0 ? "draw" : rope < 0 ? "haldi" : "geru";
    await this.enter("result", DHOL.resultMs);
    await this.reward();
  }

  private async reward() {
    const { haldi, geru } = this.players();
    if (this.winner === "draw" || !haldi || !geru) return;
    const winners = this.ctx
      .getWebSockets()
      .map((socket) => socket.deserializeAttachment() as Seat)
      .filter((seat) => seat.userId && seat.side === this.winner && (this.tappers.get(seat.userId)?.taps ?? 0) >= MIN_TAPS_FOR_XP);
    if (!winners.length) return;
    const statement = this.env.DB.prepare(
      `INSERT INTO scores (user_id, game, day, points, xp) SELECT id, 'dhol', ?2, 1, ?3 FROM users WHERE id = ?1
       ON CONFLICT (user_id, game, day) DO UPDATE SET points = points + 1, xp = MIN(?4, xp + ?3)`,
    );
    const day = istDay(Date.now());
    try {
      await this.env.DB.batch(winners.map((seat) => statement.bind(seat.userId, day, DHOL.winXp, MAX_DAILY_XP)));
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

  private broadcast() {
    const state = JSON.stringify(this.state());
    for (const socket of this.ctx.getWebSockets()) this.sendText(socket, state);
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
