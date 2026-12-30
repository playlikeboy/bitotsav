import { EVENTS_2026, type FestEvent } from "@bitotsav/shared";
import { describe, expect, test } from "vitest";
import { drawCreature } from "../src/art/creatures.ts";
import { alsoOn, isDayEvent, longestWord, type Player, showOf } from "../src/lib/show.ts";

const find = (id: string): FestEvent => {
  const event = EVENTS_2026.find((candidate) => candidate.id === id);
  if (!event) throw new Error(`No event ${id}`);
  return event;
};
const looksLeft = ({ seed, species, isFlipped }: Player) => drawCreature(seed, 0, species).facesLeft !== isFlipped;

describe("the stage of an event", () => {
  test("has one animal for each person in a full team, and never more than six", () => {
    for (const event of EVENTS_2026) expect(showOf(event).band).toHaveLength(Math.min(6, event.teamMax));
  });

  test("always looks the same for the same event, and different for another", () => {
    expect(showOf(find("bit-roadies"))).toEqual(showOf(find("bit-roadies")));
    expect(showOf(find("bit-roadies")).crowd).not.toEqual(showOf(find("battle-of-bands")).crowd);
  });

  test("has everyone looking at the middle, and no two neighbours alike", () => {
    for (const event of EVENTS_2026) {
      const { band, crowd } = showOf(event);
      for (const row of [band, crowd]) {
        expect(row.map(looksLeft)).toEqual(row.map((_, index) => index >= row.length / 2));
        for (const [index, player] of row.entries()) expect(player.species).not.toBe(row[index + 1]?.species);
      }
    }
  });

  test("keeps at most four on a narrow screen, and they are the ones in the middle", () => {
    const onPhone = (teamMax: number) =>
      showOf({ id: "x", category: "Formal", teamMax })
        .band.map(({ isExtra }) => (isExtra ? "-" : "o"))
        .join("");
    expect([1, 4, 5, 6, 8].map(onPhone)).toEqual(["o", "oooo", "-ooo-", "-oooo-", "-oooo-"]);
  });

  test("is painted by the kind of event", () => {
    expect((["Flagship", "Formal", "Informal"] as const).map((category) => showOf({ id: "x", category, teamMax: 1 }).paint)).toEqual(["haldi", "palash", "cream"]);
  });

  test("sizes the name by its longest word", () => {
    expect(longestWord("Battle of Bands")).toBe(6);
    expect(longestWord("Speedcubing Battle")).toBe(11);
  });
});

describe("the rest of the page", () => {
  test("tells people that they need no pass only when the event is over by six", () => {
    expect(isDayEvent({ startsAt: "09:00", endsAt: "12:00" })).toBe(true);
    expect(isDayEvent({ startsAt: "15:00", endsAt: "18:00" })).toBe(true);
    expect(isDayEvent({ startsAt: "17:00", endsAt: "20:00" })).toBe(false);
    expect(isDayEvent({ startsAt: "22:00", endsAt: "00:30" })).toBe(false);
  });

  test("lists what else is on that day, in order, without this event and without cancelled ones", () => {
    const base = find("bit-roadies");
    const events: FestEvent[] = [
      base,
      { ...base, id: "late", startsAt: "00:30", endsAt: "02:00" },
      { ...base, id: "noon", startsAt: "12:00", endsAt: "13:00" },
      { ...base, id: "off", status: "cancelled" },
      { ...base, id: "tomorrow", day: base.day + 1 },
    ];
    expect(alsoOn(base, events).map(({ id }) => id)).toEqual(["noon", "late"]);
  });
});
