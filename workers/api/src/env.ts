import type { Role, Shown } from "@bitotsav/shared";
import type { Context } from "hono";
import type { DholRoom } from "./do/dhol.ts";
import type { LiveHub } from "./do/live.ts";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  EMAIL: SendEmail;
  LIVE: DurableObjectNamespace<LiveHub>;
  DHOL: DurableObjectNamespace<DholRoom>;
  RL_IP: RateLimit;
  RL_USER: RateLimit;
  RL_SOCKET: RateLimit;
  ORIGIN: string;
  /** Sign-in emails a day, so a script cannot run up a bill. */
  EMAIL_DAILY_LIMIT: string;
  EMAIL_FROM: string;
  TURNSTILE_SITE_KEY: string;
  ANDROID_CERT_SHA256: string;
  // Secrets
  APP_SECRET: string;
  PASS_SIGNING_KEY: string;
  VAPID_PRIVATE_KEY: string;
  TURNSTILE_SECRET: string;
  /** Comma-separated. The only people who can open the admin page. Read on every request. */
  ADMIN_EMAILS: string;
}

export interface UserRow {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  college: string | null;
  roll: string | null;
  is_bit: number;
  role: Role;
  shown: Shown;
}

export type AppEnv = { Bindings: Env; Variables: { user: UserRow } };
export type AppContext = Context<AppEnv>;
