import { DurableObject } from "cloudflare:workers";
import type { AlertKind, LiveAlert } from "@bitotsav/shared";
import type { Env } from "../env.ts";
import { forgetPhones, phonesFor } from "../lib/phones.ts";
import { type PushMessage, pushSender } from "../lib/push.ts";

export type LiveMessage =
  { type: "announcement" } | { type: "alert"; alert: LiveAlert } | { type: "events" } | { type: "leaderboard" } | { type: "crowd"; zone: string; inside: number };

interface PushJob {
  message: PushMessage;
  eventIds: string[];
  keepSeconds: number;
  startedAt: number;
  /** The last phone that was sent this alert. */
  cursor: number;
}

/**
 * Phones told in one alarm, for all alerts together. Cloudflare's free plan allows 50 outside
 * requests in one run, and any above that would be lost.
 */
const PHONES_AT_ONCE = 45;
const PUSH_GAP_MS = 100;
const JOBS_AT_ONCE = 5;
const JOB_PREFIX = "job:";
/** Padded, so the oldest alert sorts first. */
const jobKey = (id: number) => `${JOB_PREFIX}${String(id).padStart(12, "0")}`;
/** How long an alert waits for a phone that is off. Nobody needs to hear that a show began hours ago. */
const KEEP_SECONDS: Record<AlertKind, number> = { news: 12 * 3600, start: 3600 };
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

  /** Shows an alert on every open page at once, then starts pushing it to phones. */
  async announce(alert: LiveAlert): Promise<void> {
    this.broadcast({ type: "alert", alert });
    const { id, title, body, url, kind, eventIds } = alert;
    const job: PushJob = { message: { id, title, body, url }, eventIds, keepSeconds: KEEP_SECONDS[kind], startedAt: Date.now(), cursor: 0 };
    await this.ctx.storage.put(jobKey(id), job);
    await this.ctx.storage.setAlarm(Date.now());
  }

  /** Phones that have not had the alert yet will not get it. */
  async withdraw(id: number): Promise<void> {
    await this.ctx.storage.delete(jobKey(id));
    this.broadcast({ type: "announcement" });
  }

  /**
   * Each alert walks through the phones in batches, one batch an alarm, so a big crowd never
   * hits a request limit. Alerts sent close together each keep their own place and share the alarm.
   */
  override async alarm() {
    const jobs = await this.ctx.storage.list<PushJob>({ prefix: JOB_PREFIX, limit: JOBS_AT_ONCE });
    const share = Math.floor(PHONES_AT_ONCE / Math.max(1, jobs.size));
    for (const [key, job] of jobs) {
      try {
        await this.pushBatch(key, job, share);
      } catch (error) {
        // The job keeps its place for the next alarm. Throwing here would hold up every alert behind it.
        console.error("push_batch_failed", key, (error as Error).message);
      }
    }
    const waiting = await this.ctx.storage.list({ prefix: JOB_PREFIX, limit: 1 });
    if (waiting.size) await this.ctx.storage.setAlarm(Date.now() + PUSH_GAP_MS);
  }

  private async pushBatch(key: string, job: PushJob, size: number): Promise<void> {
    const isStale = Date.now() > job.startedAt + job.keepSeconds * 1000;
    const phones = isStale ? [] : await phonesFor(this.env, job.eventIds, job.cursor, size);
    const send = pushSender(this.env);
    const outcomes = await Promise.allSettled(phones.map((phone) => send(phone, job.message, job.keepSeconds)));
    const deliveries = outcomes.map((outcome) => (outcome.status === "fulfilled" ? outcome.value : "failed"));
    const failed = deliveries.filter((delivery) => delivery === "failed").length;
    if (failed) console.error("push_failed", failed, "of", phones.length);
    const gone = phones.filter((_, i) => deliveries[i] === "gone").map((phone) => phone.id);
    // These phones were just sent the alert. If tidying up fails, they must not get it twice.
    await forgetPhones(this.env, gone).catch((error: Error) => console.error("forget_phones_failed", error.message));

    const last = phones.at(-1);
    if (!last || phones.length < size) await this.ctx.storage.delete(key);
    // It may have been taken down while this batch was on its way.
    else if (await this.ctx.storage.get(key)) await this.ctx.storage.put(key, { ...job, cursor: last.id });
  }
}

export const liveHub = (env: Env) => env.LIVE.get(env.LIVE.idFromName("fest"));
