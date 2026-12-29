import { describe, expect, it } from "vitest";
import {
  compassFor,
  continueWalk,
  cueFor,
  cutAt,
  findPlace,
  findRoute,
  googleMapsUrl,
  lengths,
  locate,
  metresText,
  PLACES,
  type Spot,
  spotAt,
  startWalk,
  stepText,
} from "../src/index.ts";

const at = (id: string): Spot => findPlace(id)?.at as Spot;
const textsOf = (from: string, to: string): string[] => {
  const route = findRoute(at(from), at(to));
  return route.steps.map((_, index) => stepText(route, index, findPlace(to)?.name ?? ""));
};

describe("putting a route into words", () => {
  it("names landmarks and says where the road starts and ends", () => {
    expect(textsOf("shorbagh-1", "hot-n-cold")).toEqual([
      "Walk out to the road",
      "Turn right onto the road",
      "Turn right by Apni Rasoi",
      "Turn left off the road by Inner Canteen",
      "You reach Hot 'N' Cold",
    ]);
  });

  it("has words for every step between every two places", () => {
    for (const from of PLACES.slice(0, 8)) {
      for (const to of PLACES) {
        const route = findRoute(from.at, to.at);
        for (const index of route.steps.keys()) expect(stepText(route, index, to.name)).toMatch(/^[A-Z][^{}]+$/);
      }
    }
  });

  it("rounds distances to what a phone can know", () => {
    expect([2, 14, 63, 994, 996, 1249].map(metresText)).toEqual(["10 m", "10 m", "60 m", "990 m", "1.0 km", "1.2 km"]);
  });

  it("names the eight winds", () => {
    expect([0, 44, 91, 180, 269, 350].map(compassFor)).toEqual(["north", "north-east", "east", "south", "west", "north"]);
  });
});

describe("telling someone what comes next", () => {
  const place = "Hot 'N' Cold";
  const walk = startWalk(at("shorbagh-1"), at("hot-n-cold"));
  const alongs = lengths(walk.route.line);
  const walkedTo = (metres: number) => continueWalk(walk, spotAt(walk.route.line, alongs, metres), 5);

  it("starts with which way to set off", () => {
    const cue = cueFor(walk, place);
    expect(cue).toMatchObject({ turn: "start", text: "Walk out to the road", after: "turn right onto the road" });
    expect(cue.spoken).toBe("Walk out to the road. In 50 metres, turn right onto the road.");
  });

  it("speaks once from far, once from near, and stays quiet in between", () => {
    const keys = [80, 95, 110, 125, 150, 160].map((metres) => cueFor(walkedTo(metres), place).key);
    expect(new Set(keys).size).toBe(2);
    expect(cueFor(walkedTo(80), place).spoken).toBe("In 90 metres, turn right by Apni Rasoi.");
    expect(cueFor(walkedTo(150), place).spoken).toBe("Now turn right by Apni Rasoi.");
  });

  it("ends with the place itself", () => {
    const cue = cueFor(walkedTo(walk.route.metres - 14), place);
    expect(cue.spoken).toBe("You reach Hot 'N' Cold.");
    expect(cue.after).toBeNull();
  });

  it("says so when the route is new", () => {
    const again = startWalk(at("apni-rasoi"), at("hostel-1"), 1);
    expect(cueFor(again, "Hostel 1").spoken).toMatch(/^New route\. /);
  });
});

describe("cutting a line where someone has got to", () => {
  const line: Spot[] = [
    [0, 0],
    [10, 0],
    [10, 10],
  ];
  it("keeps both halves joined", () => {
    expect(cutAt(line, 14)).toEqual([
      [
        [0, 0],
        [10, 0],
        [10, 4],
      ],
      [
        [10, 4],
        [10, 10],
      ],
    ]);
  });
  it("copes with both ends", () => {
    expect(cutAt(line, 0)[1]).toEqual(line);
    expect(cutAt(line, 50)[1]).toEqual([[10, 10]]);
  });
});

describe("handing a place to Google Maps", () => {
  it("sends only the place, and drives from far away", () => {
    const near = new URL(googleMapsUrl(at("shorbagh-1"), 400));
    expect(near.origin + near.pathname).toBe("https://www.google.com/maps/dir/");
    expect(near.searchParams.get("travelmode")).toBe("walking");
    expect(near.searchParams.has("origin")).toBe(false);
    const [lat, lon] = (near.searchParams.get("destination") ?? "").split(",").map(Number) as [number, number];
    expect(locate(lat, lon)).toEqual(at("shorbagh-1"));
    expect(googleMapsUrl(at("shorbagh-1"), 9000)).toContain("travelmode=driving");
  });
});
