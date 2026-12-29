import { z } from "zod";
import { canonicalEmail, EVENT_STATUSES, GIVEN_ROLES, PASS_STATUSES, SQUAD_MAX, START_CHOICES, ZONES } from "./constants.ts";
import { SHOWN } from "./names.ts";
import { parseId } from "./pass.ts";

const singleLine = (max: number) =>
  z
    .string()
    .trim()
    .min(2)
    .max(max)
    .regex(/^[^\p{Cc}\p{Cf}<>]+$/u, "Use letters, numbers and spaces only");

const base64Url = (length: number) =>
  z
    .string()
    .length(length)
    .regex(/^[\w-]+$/);
const passId = z.string().transform((value, ctx) => {
  const id = parseId(value);
  if (id) return id;
  ctx.addIssue({ code: "custom", message: "A pass code has 8 letters or numbers" });
  return z.NEVER;
});

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a full email address"));

/** Signing in and the hostel list use this form, so one inbox is one person. */
const accountEmail = emailSchema.transform(canonicalEmail);

export const otpRequestSchema = z.object({ email: accountEmail, turnstile: z.string().max(2048) });
export const otpVerifySchema = z.object({ email: accountEmail, code: z.string().regex(/^\d{6}$/, "The code has 6 digits") });

export const profileSchema = z.object({
  name: singleLine(60),
  phone: z
    .string()
    .transform((value) => value.replace(/[\s-]/g, "").replace(/^(\+91|0)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number")),
  college: singleLine(100).optional(),
  roll: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9/-]{4,24}$/, "Check your roll number")
    .optional(),
});

export const shownSchema = z.object({ shown: z.enum(SHOWN) });

/** 33-byte compressed P-256 key. */
export const deviceSchema = z.object({ deviceKey: base64Url(44) });

export const squadNameSchema = z.object({ name: singleLine(32) });
export const squadJoinSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9A-Z]{6}$/, "A squad code has 6 characters"),
});
export const entrySchema = z.object({ memberIds: z.array(z.string().max(40)).min(1).max(SQUAD_MAX) });

export const stampSchema = z.object({
  code: z
    .string()
    .max(80)
    .regex(/^[a-z0-9-]+\.[\w-]+$/, "That is not a stamp code"),
});

const coordinate = z.number().min(0).max(5000);
export const guessSchema = z.object({
  guesses: z
    .array(z.object({ clueId: z.string().max(8), at: z.tuple([coordinate, coordinate]) }))
    .min(1)
    .max(5),
});

const pushEndpoint = z.url().max(1000);
/** What a browser gives us so that only it can read our messages: a 65-byte P-256 key and a 16-byte secret. */
export const pushSchema = z.object({
  endpoint: pushEndpoint,
  keys: z.object({ p256dh: base64Url(87), auth: base64Url(22) }),
  /** Left out when the browser renews by itself, so the earlier choice stays. */
  events: z.enum(START_CHOICES).optional(),
  /** The address this one takes over from, when the browser changed it. */
  replaces: pushEndpoint.optional(),
});
export type PushSubscriptionInput = z.infer<typeof pushSchema>;
export const pushOffSchema = z.object({ endpoint: pushEndpoint });

const scanBase = z.object({
  id: z.uuid(),
  zone: z.enum(ZONES),
  direction: z.enum(["in", "out"]),
});
export const scanSchema = scanBase.and(
  z.union([
    z.object({ method: z.literal("qr"), payload: z.string().max(700) }),
    z.object({ method: z.literal("code"), payload: passId }),
    z.object({ method: z.literal("band"), payload: z.string().max(60) }),
  ]),
);
export type ScanInput = z.infer<typeof scanSchema>;

export const syncSchema = z.object({
  scans: z
    .array(scanBase.extend({ passId, method: z.enum(["qr", "code", "band"]), at: z.number().int().positive() }))
    .min(1)
    .max(100),
});
export type QueuedScan = z.input<typeof syncSchema>["scans"][number];

export const bandSchema = z.object({ passId, band: z.string().max(60) });

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const settingsSchema = z
  .object({
    editionName: singleLine(40),
    startDate: isoDate.nullable(),
    days: z.number().int().min(1).max(7),
    passesOpen: z.boolean(),
    arenaCapacity: z.number().int().min(0).max(100_000),
    helpEmail: emailSchema.nullable(),
    startAlerts: z.boolean(),
    alertMinutes: z.number().int().min(0).max(60),
  })
  .partial();

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time, like 18:30");
export const eventPatchSchema = z
  .object({
    name: singleLine(80),
    about: z.string().trim().max(300),
    venue: singleLine(80),
    placeId: z.string().max(40).nullable(),
    day: z.number().int().min(0).max(7),
    startsAt: clock,
    endsAt: clock,
    status: z.enum(EVENT_STATUSES),
    notice: z.string().trim().max(200).nullable(),
  })
  .partial();

export const resultsSchema = z.object({
  places: z.array(z.object({ position: z.number().int().min(1).max(3), squadId: z.string().max(40) })).max(3),
});

/** A page on this site. "//evil.example" and "https:" are other sites, so one slash and no colon. */
const pagePath = z
  .string()
  .max(200)
  .regex(/^\/(?!\/)[\w/?=&.%-]*$/, "Pick a page on this site");

export const announcementSchema = z.object({
  title: z.string().trim().min(3).max(80),
  body: z.string().trim().max(400),
  url: pagePath.nullable().default(null),
  toPhones: z.boolean(),
});

export const personPatchSchema = z.object({ role: z.enum(GIVEN_ROLES), name: singleLine(60) }).partial();
export const passPatchSchema = z.object({ status: z.enum(PASS_STATUSES) });
export const rosterSchema = z.object({ emails: z.array(accountEmail).min(1).max(500) });
export const rosterCheckSchema = z.object({ email: accountEmail });
