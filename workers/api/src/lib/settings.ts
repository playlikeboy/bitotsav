import type { FestSettings } from "@bitotsav/shared";
import type { Env } from "../env.ts";

const DEFAULTS: FestSettings = {
  editionName: "Bitotsav 2027",
  startDate: null,
  days: 3,
  passesOpen: true,
  visitorsOpen: true,
  visitorCap: 3000,
  arenaCapacity: 5000,
  helpEmail: null,
};

export async function getSettings(env: Env): Promise<FestSettings> {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'fest'").first<{ value: string }>();
  return { ...DEFAULTS, ...(row ? (JSON.parse(row.value) as Partial<FestSettings>) : {}) };
}

export const saveSettings = (env: Env, settings: FestSettings) =>
  env.DB.prepare("INSERT INTO settings (key, value) VALUES ('fest', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(settings)).run();

const DAY_MS = 86_400_000;
const UNDATED_VALID_DAYS = 30;

/** Passes last through the night after the final day. While dates are unknown they renew monthly. */
export function passExpiryDay(settings: FestSettings, nowMs: number): number {
  const start = settings.startDate ? Date.parse(`${settings.startDate}T00:00:00Z`) : nowMs;
  return Math.floor(start / DAY_MS) + (settings.startDate ? settings.days : UNDATED_VALID_DAYS);
}
