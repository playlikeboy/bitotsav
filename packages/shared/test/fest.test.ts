import { describe, expect, it } from "vitest";
import {
  announcementSchema,
  CLUES,
  CLUES_PER_DAY,
  canonicalEmail,
  cluesFor,
  deviceSchema,
  EVENTS_2026,
  eventMinutes,
  eventsOverlap,
  eventWindow,
  findPlace,
  gateDayStart,
  isBitEmail,
  istDay,
  locate,
  niceTime,
  PLACES,
  profileSchema,
  ropePosition,
  SQUAD_MAX,
  scanSchema,
  scoreGuess,
  shortName,
  squadNameSchema,
} from "../src/index.ts";

describe("2026 line-up", () => {
  it("has unique ids, valid times and possible team sizes", () => {
    expect(new Set(EVENTS_2026.map((event) => event.id)).size).toBe(EVENTS_2026.length);
    for (const event of EVENTS_2026) {
      expect(event.startsAt).toMatch(/^\d\d:\d\d$/);
      expect(event.day).toBeGreaterThanOrEqual(1);
      expect(event.teamMin).toBeLessThanOrEqual(event.teamMax);
      expect(event.teamMax).toBeLessThanOrEqual(SQUAD_MAX);
      if (event.placeId) expect(findPlace(event.placeId), event.id).not.toBeNull();
    }
  });
  it("carries no phone numbers or email addresses", () => {
    expect(JSON.stringify(EVENTS_2026)).not.toMatch(/[6-9]\d{9}|\S@\S/);
  });
  it("spots clashes, including past midnight", () => {
    const slot = (day: number, startsAt: string, endsAt: string) => ({ day, startsAt, endsAt });
    expect(eventsOverlap(slot(1, "09:00", "12:00"), slot(1, "11:59", "13:00"))).toBe(true);
    expect(eventsOverlap(slot(1, "09:00", "12:00"), slot(1, "12:00", "15:00"))).toBe(false);
    expect(eventsOverlap(slot(1, "09:00", "12:00"), slot(2, "09:00", "12:00"))).toBe(false);
    expect(eventsOverlap(slot(1, "23:00", "02:00"), slot(1, "23:30", "23:45"))).toBe(true);
  });
  it("turns day and clock into Indian time", () => {
    const window = eventWindow({ day: 2, startsAt: "21:30", endsAt: "00:30" }, "2027-03-19");
    expect(window?.map((at) => new Date(at).toISOString())).toEqual(["2027-03-20T16:00:00.000Z", "2027-03-20T19:00:00.000Z"]);
    expect(eventWindow({ day: 1, startsAt: "09:00", endsAt: "10:00" }, null)).toBeNull();
  });
  it("counts a show after midnight as part of the night before", () => {
    const late = { day: 1, startsAt: "00:30", endsAt: "02:00" };
    expect(eventWindow(late, "2027-03-19")?.map((at) => new Date(at).toISOString())).toEqual(["2027-03-19T19:00:00.000Z", "2027-03-19T20:30:00.000Z"]);
    expect(eventsOverlap(late, { day: 1, startsAt: "22:00", endsAt: "01:00" })).toBe(true);
    expect(eventsOverlap(late, { day: 1, startsAt: "01:00", endsAt: "09:00" })).toBe(true);
    expect(eventsOverlap(late, { day: 1, startsAt: "09:00", endsAt: "12:00" })).toBe(false);
  });
  it("gives the minutes of a show, on past midnight", () => {
    expect(eventMinutes({ startsAt: "09:00", endsAt: "10:30" })).toEqual([540, 630]);
    expect(eventMinutes({ startsAt: "21:30", endsAt: "00:30" })).toEqual([1290, 1470]);
    expect(eventMinutes({ startsAt: "00:30", endsAt: "02:00" })).toEqual([1470, 1560]);
  });
  it("writes a clock the way people say it", () => {
    expect(["09:00", "18:30", "00:00", "12:00"].map(niceTime)).toEqual(["9 am", "6:30 pm", "12 am", "12 pm"]);
  });
});

describe("campus map", () => {
  it("places the auditorium where GPS says it is", () => {
    const spot = locate(23.42267, 85.43896) as [number, number];
    const auditorium = findPlace("gp-birla");
    expect(Math.hypot(spot[0] - (auditorium?.at[0] ?? 0), spot[1] - (auditorium?.at[1] ?? 0))).toBeLessThan(10);
  });
  it("returns null off campus", () => expect(locate(28.6, 77.2)).toBeNull());
  it("has unique place ids", () => expect(new Set(PLACES.map((place) => place.id)).size).toBe(PLACES.length));
});

describe("games", () => {
  it("points every clue at a real place", () => {
    for (const clue of CLUES) expect(findPlace(clue.placeId), clue.id).not.toBeNull();
  });
  it("gives five different clues a day and changes at midnight IST", () => {
    const beforeMidnight = Date.UTC(2027, 2, 20, 18, 29);
    const afterMidnight = Date.UTC(2027, 2, 20, 18, 31);
    expect(istDay(beforeMidnight)).toBe("2027-03-20");
    expect(istDay(afterMidnight)).toBe("2027-03-21");
    expect(new Set(cluesFor(beforeMidnight).map((clue) => clue.id)).size).toBe(CLUES_PER_DAY);
    expect(cluesFor(beforeMidnight)).not.toEqual(cluesFor(afterMidnight));
  });
  it("starts a gate day at 5 am in India", () => {
    const fiveAm = Date.parse("2027-03-20T05:00:00+05:30");
    expect(gateDayStart(fiveAm)).toBe(fiveAm);
    expect(gateDayStart(fiveAm + 86_399_999)).toBe(fiveAm);
    expect(gateDayStart(fiveAm - 1)).toBe(fiveAm - 86_400_000);
  });
  it("scores 100 on the spot and falls with distance", () => {
    const clue = CLUES[0] as (typeof CLUES)[number];
    const [x, y] = findPlace(clue.placeId)?.at ?? [0, 0];
    expect(scoreGuess(clue, [x, y]).points).toBe(100);
    expect(scoreGuess(clue, [x + 200, y]).points).toBeLessThan(50);
    expect(scoreGuess(clue, [x, y + 1500]).points).toBe(0);
  });
  it("gives the bigger dhol side no advantage", () => {
    expect(ropePosition({ haldi: 0, geru: 0 }, { haldi: 0, geru: 0 })).toBe(0);
    expect(ropePosition({ haldi: 100, geru: 200 }, { haldi: 10, geru: 20 })).toBe(0);
    expect(ropePosition({ haldi: 0, geru: 5 }, { haldi: 1, geru: 1 })).toBe(1);
  });
});

describe("input rules", () => {
  it("only trusts the real college domain", () => {
    expect(isBitEmail("btech00000.24@bitmesra.ac.in")).toBe(true);
    expect(isBitEmail("a@evil-bitmesra.ac.in")).toBe(false);
    expect(isBitEmail("a@bitmesra.ac.in.evil.com")).toBe(false);
  });
  it("sees one inbox behind tags and Gmail dots", () => {
    expect(canonicalEmail("Asha.K+fest@Gmail.com")).toBe("ashak@gmail.com");
    expect(canonicalEmail("a.k@googlemail.com")).toBe("ak@gmail.com");
    // Dots matter everywhere else.
    expect(canonicalEmail("btech00000.24+x@bitmesra.ac.in")).toBe("btech00000.24@bitmesra.ac.in");
    expect(canonicalEmail("+odd@example.com")).toBe("+odd@example.com");
  });
  it("shortens names for boards and saved gate lists", () => {
    expect(["Asha Devi Kumari", "Asha", "", null].map(shortName)).toEqual(["Asha K.", "Asha", "Someone", "Someone"]);
  });
  it("normalises phone numbers", () => {
    expect(profileSchema.parse({ name: "Asha", phone: "+91 98765-43210" }).phone).toBe("9876543210");
    expect(profileSchema.safeParse({ name: "Asha", phone: "12345" }).success).toBe(false);
  });
  it("refuses markup and invisible characters in names", () => {
    for (const name of ["<b>x</b>", "a\u202Eb", "a\u0000b", " x "]) expect(squadNameSchema.safeParse({ name }).success, name).toBe(false);
    expect(squadNameSchema.parse({ name: " टीम चाय " }).name).toBe("टीम चाय");
  });
  it("checks scans by method", () => {
    const base = { id: crypto.randomUUID(), zone: "arena", direction: "in" };
    expect(scanSchema.parse({ ...base, method: "code", payload: "k7q2 9xmd" }).payload).toBe("K7Q29XMD");
    expect(scanSchema.safeParse({ ...base, method: "code", payload: "nope" }).success).toBe(false);
    expect(scanSchema.safeParse({ ...base, method: "psychic", payload: "x" }).success).toBe(false);
    expect(deviceSchema.safeParse({ deviceKey: "short" }).success).toBe(false);
  });
});

describe("announcement links", () => {
  const isAllowed = (url: string) => announcementSchema.safeParse({ title: "Food stalls", body: "", toPhones: true, url }).success;
  it("stay on this site", () => {
    expect(["/", "/map?place=shorbagh-1", "/events/battle-of-bands"].map(isAllowed)).toEqual([true, true, true]);
    expect(["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "events"].some(isAllowed)).toBe(false);
  });
});
