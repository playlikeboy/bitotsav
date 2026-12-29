import type { FestEvent } from "@bitotsav/shared";
import { describe, expect, test } from "vitest";
import { addBeat, type Beats, NO_BEATS, speedOf } from "../src/lib/beats.ts";
import { isOver } from "../src/lib/fest.ts";
import { PAST_ARTISTS } from "../src/lib/pastArtists.ts";
import { clockAt, crowdOfDay, edgeOf, eventsAt, FIRST_MINUTE, LAST_MINUTE, MINUTE_STEP, minuteOf, minuteUnder, orbAt, SUNSET, shareOf } from "../src/lib/sun.ts";

type Planned = Pick<FestEvent, "name" | "day" | "startsAt" | "endsAt" | "status" | "category">;

const event = (name: string, startsAt: string, endsAt: string, more: Partial<Planned> = {}): Planned => ({
  name,
  day: 1,
  startsAt,
  endsAt,
  status: "scheduled",
  category: "Informal",
  ...more,
});

const drum = (times: readonly number[]): Beats => times.reduce(addBeat, NO_BEATS);

describe("the day under the sun", () => {
  test("runs from eight in the morning until two at night", () => {
    expect(shareOf(FIRST_MINUTE)).toBe(0);
    expect(shareOf(LAST_MINUTE)).toBe(1);
    expect(minuteOf(shareOf(14 * 60))).toBe(14 * 60);
    expect(clockAt(FIRST_MINUTE)).toBe("8 am");
    expect(clockAt(25 * 60 + 45)).toBe("1:45 am");
  });

  test("a point of the sky is a quarter of an hour, and beyond its ends the day stops", () => {
    for (const width of [320, 390, 1440]) {
      const xOf = (minute: number) => edgeOf(width) + shareOf(minute) * (width - edgeOf(width) * 2);
      expect(minuteUnder(xOf(12 * 60), width)).toBe(12 * 60);
      expect(minuteUnder(xOf(18 * 60 + 15) + 0.5, width)).toBe(18 * 60 + 15);
      expect(minuteUnder(-50, width)).toBe(FIRST_MINUTE);
      expect(minuteUnder(width + 50, width)).toBe(LAST_MINUTE - MINUTE_STEP);
    }
  });

  test("the sun is highest at noon, sets, and the moon comes up", () => {
    expect(orbAt(12 * 60)).toEqual({ isMoon: false, height: 1 });
    expect(orbAt(SUNSET - MINUTE_STEP).isMoon).toBe(false);
    expect(orbAt(SUNSET)).toEqual({ isMoon: true, height: 0 });
    expect(orbAt(24 * 60).height).toBeCloseTo(1);
  });

  test("an event is on from its first minute until just before its last", () => {
    const dance = event("Footloose", "09:00", "12:00");
    expect(eventsAt([dance], 1, 9 * 60)).toEqual([dance]);
    expect(eventsAt([dance], 1, 12 * 60 - 1)).toEqual([dance]);
    expect(eventsAt([dance], 1, 12 * 60)).toEqual([]);
    expect(eventsAt([dance], 2, 9 * 60)).toEqual([]);
  });

  test("a night event is still on after midnight", () => {
    const bands = event("Battle of Bands", "21:00", "01:00");
    expect(eventsAt([bands], 1, 24 * 60 + 30)).toEqual([bands]);
  });

  test("headline events come first, and cancelled ones do not come at all", () => {
    const list = [
      event("Quiz", "09:00", "12:00"),
      event("Off", "09:00", "12:00", { status: "cancelled" }),
      event("Big", "10:00", "12:00", { category: "Flagship" }),
      event("Early", "08:00", "12:00"),
    ];
    expect(eventsAt(list, 1, 11 * 60).map(({ name }) => name)).toEqual(["Big", "Early", "Quiz"]);
  });

  test("the comb has a tooth for each quarter of an hour", () => {
    const crowd = crowdOfDay([event("A", "09:00", "10:00"), event("B", "09:30", "10:00")], 1);
    expect(crowd).toHaveLength((LAST_MINUTE - FIRST_MINUTE) / MINUTE_STEP);
    expect(crowd.slice(3, 9)).toEqual([0, 1, 1, 2, 2, 0]);
  });
});

describe("the speed of the dhol", () => {
  test("takes a few beats to tell", () => {
    expect(speedOf(NO_BEATS)).toBeNull();
    expect(speedOf(drum([0, 100, 200]))).toBeNull();
    expect(speedOf(drum([0, 200, 400, 600]))).toBe(5);
  });

  test("counts only the last seconds, but remembers every beat", () => {
    const beats = drum([0, 100, 200, 10_000, 10_500, 11_000, 11_500]);
    expect(beats.count).toBe(7);
    expect(speedOf(beats)).toBe(2);
  });

  test("two beats at the same moment have no speed", () => {
    expect(speedOf(drum([5, 5, 5, 5]))).toBeNull();
  });
});

describe("the end of the fest", () => {
  const settings = { startDate: "2027-03-19", days: 3 };
  test("is the midnight after the last day, in India", () => {
    expect(isOver(settings, Date.parse("2027-03-21T23:59:00+05:30"))).toBe(false);
    expect(isOver(settings, Date.parse("2027-03-22T00:00:00+05:30"))).toBe(true);
    expect(isOver({ ...settings, startDate: null }, Date.parse("2030-01-01T00:00:00Z"))).toBe(false);
  });
});

describe("past artists", () => {
  test("newest first, one line for each year", () => {
    const years = PAST_ARTISTS.map(({ year }) => year);
    expect(years).toEqual([...new Set(years)].toSorted((a, b) => b - a));
    expect(PAST_ARTISTS.every(({ name }) => name.trim().length > 0)).toBe(true);
  });
});
