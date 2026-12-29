import { describe, expect, it } from "vitest";
import { type Player, rank, shownAs, shownSchema } from "../src/index.ts";

const ASHA: Player = { name: "Asha Devi Kumari", college: "BIT Mesra", squad: "Palash", shown: "short" };

describe("shownAs", () => {
  it("shows only what the person chose", () => {
    expect(shownAs(ASHA)).toEqual({ name: "Asha K.", detail: null });
    expect(shownAs({ ...ASHA, shown: "name" })).toEqual({ name: "Asha Devi Kumari", detail: null });
    expect(shownAs({ ...ASHA, shown: "all" })).toEqual({ name: "Asha Devi Kumari", detail: "BIT Mesra, Palash" });
  });

  it("copes with missing details", () => {
    expect(shownAs({ ...ASHA, squad: null, shown: "all" }).detail).toBe("BIT Mesra");
    expect(shownAs({ ...ASHA, squad: null, college: null, shown: "all" }).detail).toBeNull();
    for (const shown of ["short", "name", "all"] as const) expect(shownAs({ name: null, college: null, squad: null, shown })).toEqual({ name: "Someone", detail: null });
  });

  it("drops characters that could turn a line of the board around", () => {
    const tricky = `\u202EAsha\u0007 \u2066Kumari\u2069`;
    expect(shownAs({ ...ASHA, name: tricky, shown: "name" }).name).toBe("Asha Kumari");
    expect(shownAs({ ...ASHA, name: tricky }).name).toBe("Asha K.");
    expect(shownAs({ ...ASHA, squad: "Pal\u2028ash", shown: "all" }).detail).toBe("BIT Mesra, Palash");
  });

  it("keeps names in other scripts whole", () => {
    expect(shownAs({ ...ASHA, name: "श्रीनिवास रामानुजन", shown: "name" }).name).toBe("श्रीनिवास रामानुजन");
  });
});

describe("shownSchema", () => {
  it("takes the three choices and nothing else", () => {
    expect(shownSchema.parse({ shown: "all" })).toEqual({ shown: "all" });
    expect(shownSchema.safeParse({ shown: "email" }).success).toBe(false);
  });
});

describe("rank", () => {
  const places = (entries: [number, number][]) =>
    rank(entries.map(([score, tieBreak]) => ({ score, tieBreak }))).map((entry) => [entry.place, entry.score, entry.tieBreak]);

  it("shares places fairly and lets the tie break decide first", () => {
    expect(
      places([
        [5, 0],
        [9, 0],
        [5, 0],
        [1, 0],
        [5, 3],
      ]),
    ).toEqual([
      [1, 9, 0],
      [2, 5, 3],
      [3, 5, 0],
      [3, 5, 0],
      [5, 1, 0],
    ]);
    expect(places([])).toEqual([]);
  });
});
