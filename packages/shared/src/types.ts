import type { Category, EventStatus, PassStatus, Role, Tier, Zone } from "./constants.ts";

export interface FestEvent {
  id: string;
  name: string;
  category: Category;
  organizer: string;
  about: string;
  description: string;
  venue: string;
  placeId: string | null;
  day: number;
  startsAt: string;
  endsAt: string;
  teamMin: number;
  teamMax: number;
  points: [number, number, number] | null;
  rules: string[];
  judging: string[];
  status: EventStatus;
  notice: string | null;
}

export interface Me {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  college: string | null;
  roll: string | null;
  isBit: boolean;
  role: Role;
  /** A pass carries the name, so only the help desk can change it from then on. */
  hasPass: boolean;
  xp: number;
}

export interface PassView {
  id: string;
  tier: Tier;
  status: PassStatus;
  epoch: number;
  hasBand: boolean;
  nightRequested: boolean;
  inside: Zone[];
  /** base64url certificate for the device that asked. Null until the pass is active. */
  cert: string | null;
}

export type ScanResult =
  "admit" | "exit" | "already_inside" | "not_inside" | "wrong_tier" | "waitlist" | "revoked" | "unknown" | "forged" | "expired" | "stale" | "replaced" | "unreadable";

export type ScanMethod = "qr" | "code" | "band";

export interface ScanOutcome {
  id: string;
  result: ScanResult;
  passId: string | null;
  name: string | null;
  tier: Tier | null;
  college: string | null;
  lastAt: number | null;
  offline: boolean;
}

export interface CrewBundle {
  publicKey: string;
  serverTime: number;
  revoked: string[];
  epochs: Record<string, number>;
  /** What a wristband says after its prefix, with its signature, to the pass it opens. */
  bands: Record<string, string>;
  /** Every active pass, so a made-up code is refused with no signal. */
  names: Record<string, string>;
}

export interface Announcement {
  id: number;
  title: string;
  body: string;
  urgent: boolean;
  createdAt: number;
}

export interface FestSettings {
  editionName: string;
  /** ISO date of day 1 in IST, or null while dates are unannounced. */
  startDate: string | null;
  days: number;
  passesOpen: boolean;
  visitorsOpen: boolean;
  visitorCap: number;
  arenaCapacity: number;
  helpEmail: string | null;
}

export interface SquadView {
  id: string;
  name: string;
  code: string | null;
  leaderId: string;
  points: number;
  members: { id: string; name: string }[];
  /** `isOver` entries no longer hold anyone in the squad. */
  entries: { eventId: string; memberIds: string[]; isOver: boolean }[];
}
