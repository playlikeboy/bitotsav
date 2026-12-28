import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env.ts";
import { sendPush, vapidHeader } from "../lib/push.ts";

export type LiveMessage = { type: "announcement" } | { type: "events" } | { type: "leaderboard" } | { type: "crowd"; zone: string; inside: number };

const PUSH_BATCH = 100;
const PUSH_GAP_MS = 500;
/** Past this, phones keep the page they have and refresh when opened. Crew always get in. */
const MAX_PUBLIC_SOCKETS = 10_000;

/** One hub for the whole fest. Sockets hibernate, so idle phones cost nothing. */
export class LiveHub extends DurableObject<Env> {
  private publicCount: number;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    this.publicCount = ctx.getWebSockets("public").length;
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response(null, { status: 426 });
    const audience = request.headers.get("X-Audience") === "crew" ? "crew" : "public";
    if (audience === "public" && !this.hasRoom()) return new Response(null, { status: 503 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [audience]);
    if (audience === "public") this.publicCount += 1;
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Counting every socket is slow, so it is only done when the running count says the hub is full. */
  private hasRoom(): boolean {
    if (this.publicCount >= MAX_PUBLIC_SOCKETS) this.publicCount = this.ctx.getWebSockets("public").length;
    return this.publicCount < MAX_PUBLIC_SOCKETS;
  }

  broadcast(message: LiveMessage, audience?: "crew") {
    const text = JSON.stringify(message);
    for (const socket of this.ctx.getWebSockets(audience)) {
      try {
        socket.send(text);
      } catch {
        socket.close(1011);
      }
    }
  }

  override webSocketMessage() {
    // Phones only listen here. "ping" is answered without waking the hub.
  }

  override webSocketClose(socket: WebSocket, code: number) {
    // 1005 and 1006 are reserved and cannot be echoed back.
    socket.close(code === 1005 || code === 1006 ? 1000 : code);
    if (this.ctx.getTags(socket).includes("public")) this.publicCount -= 1;
  }

  /**
   * Walks every subscription in batches, one alarm each, so a big crowd never hits a request
   * limit. A second alert during a run starts again from the first phone, under a new number.
   */
  async startPush() {
    const run = (await this.ctx.storage.get<number>("pushRun")) ?? 0;
    await this.ctx.storage.put({ pushCursor: 0, pushRun: run + 1 });
    await this.ctx.storage.setAlarm(Date.now());
  }

  override async alarm() {
    const cursor = await this.ctx.storage.get<number>("pushCursor");
    if (cursor === undefined) return;
    const run = await this.ctx.storage.get<number>("pushRun");
    const isReplaced = async () => (await this.ctx.storage.get<number>("pushRun")) !== run;
    const { results } = await this.env.DB.prepare("SELECT id, endpoint FROM push_subscriptions WHERE id > ? ORDER BY id LIMIT ?")
      .bind(cursor, PUSH_BATCH)
      .all<{ id: number; endpoint: string }>();
    const last = results.at(-1);
    if (!last) {
      if (await isReplaced()) return;
      await this.ctx.storage.delete("pushCursor");
      return;
    }

    const tokens = new Map<string, string>();
    const outcomes = await Promise.allSettled(
      results.map(({ endpoint }) => {
        const { origin } = new URL(endpoint);
        const token = tokens.get(origin) ?? vapidHeader(this.env, endpoint, Date.now());
        tokens.set(origin, token);
        return sendPush(endpoint, token);
      }),
    );
    const gone = results.filter((_, i) => {
      const outcome = outcomes[i];
      return outcome?.status === "fulfilled" && !outcome.value;
    });
    const failed = outcomes.filter((outcome) => outcome.status === "rejected").length;
    if (failed) console.error("push_failed", failed);
    if (gone.length) {
      await this.env.DB.prepare(`DELETE FROM push_subscriptions WHERE id IN (${gone.map(() => "?").join(",")})`)
        .bind(...gone.map((row) => row.id))
        .run();
    }
    if (await isReplaced()) return;
    await this.ctx.storage.put("pushCursor", last.id);
    await this.ctx.storage.setAlarm(Date.now() + PUSH_GAP_MS);
  }
}

export const liveHub = (env: Env) => env.LIVE.get(env.LIVE.idFromName("fest"));
