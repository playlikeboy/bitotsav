import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { buildQr, compressKey, type PassView, type Role, type ScanOutcome, toBase64Url } from "@bitotsav/shared";
import type { Env } from "../src/env.ts";
import worker from "../src/index.ts";
import { hmac, randomToken } from "../src/lib/crypto.ts";
import { addToList } from "../src/lib/roster.ts";

export const ORIGIN = "https://bitotsav.campusloop.space";
export const SHELL =
  '<!doctype html><html><head><title>x</title><meta name="description" content="x"><meta property="og:title" content="x"><meta property="og:description" content="x"><meta property="og:url" content="x"><meta property="og:image" content="x"><link rel="canonical" href="x"></head><body><div id="root"></div></body></html>';

export interface SentMail {
  to: string;
  subject: string;
  text: string;
}
export const outbox: SentMail[] = [];

const EMAIL = {
  send: async (mail: SentMail) => {
    outbox.push(mail);
    return { messageId: "test" };
  },
} as unknown as SendEmail;
const ASSETS = {
  fetch: async (input: RequestInfo | URL) =>
    new URL(input instanceof Request ? input.url : input).pathname === "/index.html" ? new Response(SHELL) : new Response("missing", { status: 404 }),
} as unknown as Fetcher;

export const testEnv: Env = { ...env, EMAIL, ASSETS };

export interface Reply<T = unknown> {
  status: number;
  headers: Headers;
  data: T;
  error: { code: string; message: string } | undefined;
  response: Response;
}

export interface CallOptions {
  method?: string;
  body?: unknown;
  cookie?: string | undefined;
  origin?: string | null;
  ip?: string;
  headers?: Record<string, string>;
}

let nextIp = 0;
/** A new address per call, so only tests about rate limits ever meet one. */
const freshIp = () => `10.${(nextIp >> 16) & 255}.${(nextIp >> 8) & 255}.${nextIp++ & 255}`;

export async function raw(path: string, options: CallOptions = {}): Promise<Response> {
  const headers = new Headers({ "CF-Connecting-IP": options.ip ?? freshIp(), ...options.headers });
  if (options.origin !== null) headers.set("Origin", options.origin ?? ORIGIN);
  if (options.cookie) headers.set("Cookie", options.cookie);
  const init: RequestInit = { method: options.method ?? "GET", headers };
  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
    init.body = typeof options.body === "string" ? options.body : JSON.stringify(options.body);
  }
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`${ORIGIN}${path}`, init), testEnv, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

export async function call<T = unknown>(path: string, options: CallOptions = {}): Promise<Reply<T>> {
  const response = await raw(`/api${path}`, options);
  const isJson = response.headers.get("Content-Type")?.includes("json");
  const body = isJson ? ((await response.clone().json()) as { data: T; error?: { code: string; message: string } }) : undefined;
  return { status: response.status, headers: response.headers, data: body?.data as T, error: body?.error, response };
}

export interface Person {
  id: string;
  email: string;
  cookie: string;
  get: <T>(path: string) => Promise<Reply<T>>;
  send: <T>(method: string, path: string, body?: unknown) => Promise<Reply<T>>;
}

let people = 0;
export interface PersonOptions {
  role?: Role;
  isBit?: boolean;
  college?: string;
  hasProfile?: boolean;
  name?: string;
}

/** Signs someone in by writing the session a real sign-in would write. */
export async function person(options: PersonOptions = {}): Promise<Person> {
  const { role = "attendee", isBit = true, hasProfile = true } = options;
  const number = ++people;
  const id = crypto.randomUUID();
  // vitest.config.ts lists this address in ADMIN_EMAILS. Each test file has one admin.
  const email = role === "admin" ? "second@example.com" : isBit ? `btech${number}.${id.slice(0, 6)}@bitmesra.ac.in` : `visitor${number}.${id.slice(0, 6)}@example.com`;
  const college = options.college ?? (isBit ? "BIT Mesra" : "XISS Ranchi");
  const token = randomToken();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users (id, email, name, phone, college, roll, is_bit, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(
      id,
      email,
      hasProfile ? (options.name ?? `Person ${number}`) : null,
      hasProfile ? "9876543210" : null,
      isBit || hasProfile ? college : null,
      hasProfile && isBit ? "BTECH/10001/23" : null,
      isBit ? 1 : 0,
      role,
      Date.now(),
    ),
    env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").bind(await hmac(env, "session", token), id, Date.now() + 3_600_000),
  ]);
  const cookie = `__Host-sid=${token}`;
  return {
    id,
    email,
    cookie,
    get: (path) => call(path, { cookie }),
    send: (method, path, body) => call(path, { method, cookie, body }),
  };
}

export interface Phone {
  key: string;
  qr: (cert: string, at?: number) => Promise<string>;
}

export async function phone(): Promise<Phone> {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign"])) as CryptoKeyPair;
  const rawKey = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  const sign = async (message: Uint8Array<ArrayBuffer>) => new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, message));
  return { key: toBase64Url(compressKey(rawKey)), qr: (cert, at = Date.now()) => buildQr(cert, at, sign) };
}

export const putOnList = (...emails: string[]) => addToList(env, emails);

/** Puts them on the night pass list first, as an admin would. */
export async function withPass(holder: Person) {
  await putOnList(holder.email);
  const device = await phone();
  const created = await holder.send<PassView>("POST", "/pass", { deviceKey: device.key });
  if (created.status !== 201) throw new Error(`No pass: ${JSON.stringify(created.error)}`);
  const { data } = await holder.get<{ pass: PassView }>(`/pass?device=${device.key}`);
  return { device, pass: data.pass, qr: () => device.qr(data.pass.cert as string) };
}

export const scan = (crew: Person, body: Record<string, unknown>) =>
  crew.send<ScanOutcome>("POST", "/crew/scan", { id: crypto.randomUUID(), zone: "arena", direction: "in", method: "qr", ...body });
