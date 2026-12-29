import { eventWindow, type FestEvent, type LiveAlert, niceTime } from "@bitotsav/shared";
import { liveHub } from "../do/live.ts";
import type { Env } from "../env.ts";
import { listEvents } from "./rows.ts";
import { getSettings } from "./settings.ts";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
/** If the clock skips a few minutes, a start is still announced this long after it. */
const LATE_START_MS = 5 * MINUTE_MS;
/** A delayed event may go live after its printed end. */
const LATE_LIVE_MS = 3 * 3_600_000;
/** Events run from the day before day 1 to day 7. Outside that, the clock reads only the settings. */
const EARLIEST_MS = 2 * DAY_MS;
const LATEST_MS = 9 * DAY_MS;
const NAMES_IN_ALERT = 4;

interface Start {
  event: FestEvent;
  startsAt: number;
  isLive: boolean;
}

type Group = readonly [Start, ...Start[]];

/** An event that is late or called off says nothing. If it goes live later, that is announced instead. */
function isDue({ event, startsAt, isLive }: Start, endsAt: number, now: number, leadMs: number): boolean {
  if (isLive) return now < endsAt + LATE_LIVE_MS;
  return event.status === "scheduled" && now >= startsAt - leadMs && now < startsAt + LATE_START_MS;
}

async function dueStarts(env: Env, startDate: string, leadMs: number, now: number): Promise<Start[]> {
  const starts = (await listEvents(env)).flatMap((event) => {
    const [startsAt, endsAt] = eventWindow(event, startDate) ?? [0, 0];
    const start = { event, startsAt, isLive: event.status === "live" };
    return isDue(start, endsAt, now, leadMs) ? [start] : [];
  });
  if (!starts.length) return [];
  const { results } = await env.DB.prepare("SELECT event_id, starts_at FROM start_alerts").all<{ event_id: string; starts_at: number }>();
  const told = new Set(results.map((row) => `${row.event_id}@${row.starts_at}`));
  return starts.filter(({ event, startsAt }) => !told.has(`${event.id}@${startsAt}`));
}

const spot = ({ event }: Start) => `${event.name} (${event.venue})`;

/** The clock time and not "in 10 minutes", because a phone may show this late. */
function wording(starts: Group): { title: string; body: string; url: string } {
  const [{ event, isLive }, ...others] = starts;
  const when = (many: boolean) => (isLive ? `${many ? "have" : "has"} started` : `${many ? "start" : "starts"} at ${niceTime(event.startsAt)}`);
  if (!others.length) {
    return { title: `${event.name} ${when(false)}`, body: [event.venue, event.notice].filter(Boolean).join(". "), url: `/events/${event.id}` };
  }
  const named = starts.slice(0, NAMES_IN_ALERT).map(spot).join(", ");
  const rest = starts.length - NAMES_IN_ALERT;
  return { title: `${starts.length} events ${when(true)}`, body: rest > 0 ? `${named} and ${rest} more` : named, url: "/events" };
}

/**
 * Writes the alert and marks its events as told in one transaction, so two clocks running at
 * once cannot both send it. The one that comes second writes nothing and gets no id.
 */
async function claim(env: Env, starts: Group, now: number): Promise<LiveAlert | null> {
  const { title, body, url } = wording(starts);
  const { startsAt } = starts[0];
  const eventIds = starts.map(({ event }) => event.id);
  const [added] = await env.DB.batch<{ id: number }>([
    env.DB.prepare(
      `INSERT INTO announcements (title, body, urgent, kind, url, created_at)
       SELECT ?1, ?2, 1, 'start', ?3, ?4
       WHERE NOT EXISTS (SELECT 1 FROM start_alerts WHERE starts_at = ?5 AND event_id IN (SELECT value FROM json_each(?6)))
       RETURNING id`,
    ).bind(title, body, url, now, startsAt, JSON.stringify(eventIds)),
    ...eventIds.map((id) => env.DB.prepare("INSERT INTO start_alerts (event_id, starts_at) VALUES (?, ?) ON CONFLICT DO NOTHING").bind(id, startsAt)),
  ]);
  const id = added?.results[0]?.id;
  return id === undefined ? null : { id, title, body, url, kind: "start", eventIds };
}

const unclaim = (env: Env, alertId: number, starts: Group) =>
  env.DB.batch([
    env.DB.prepare("DELETE FROM announcements WHERE id = ?").bind(alertId),
    ...starts.map(({ event, startsAt }) => env.DB.prepare("DELETE FROM start_alerts WHERE event_id = ? AND starts_at = ?").bind(event.id, startsAt)),
  ]);

function together(due: readonly Start[]): Group[] {
  const groups = new Map<string, Group>();
  for (const start of due) {
    const key = `${start.startsAt} ${start.isLive}`;
    const group = groups.get(key);
    groups.set(key, group ? [...group, start] : [start]);
  }
  return [...groups.values()];
}

/** Runs every minute. Events that start together become one alert. */
export async function announceStarts(env: Env, now = Date.now()): Promise<void> {
  const { startAlerts, startDate, alertMinutes } = await getSettings(env);
  if (!startAlerts || !startDate) return;
  const dayOne = Date.parse(startDate);
  if (now < dayOne - EARLIEST_MS || now > dayOne + LATEST_MS) return;
  const due = await dueStarts(env, startDate, alertMinutes * MINUTE_MS, now);
  for (const group of together(due)) {
    const alert = await claim(env, group, now);
    if (!alert) continue;
    try {
      await liveHub(env).announce(alert);
    } catch (error) {
      // Nobody was told, so it is unclaimed and the next minute tries again.
      await unclaim(env, alert.id, group);
      throw error;
    }
  }
}

/** A delayed event that people were already told about is announced again when it goes live. */
export const forgetStart = (env: Env, eventId: string): D1PreparedStatement => env.DB.prepare("DELETE FROM start_alerts WHERE event_id = ?").bind(eventId);
