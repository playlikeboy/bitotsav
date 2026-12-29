import { describe, expect, it } from "vitest";
import {
  boxOf,
  continueWalk,
  distance,
  findPlace,
  findRoute,
  follow,
  headingAt,
  headingFrom,
  locate,
  makeNetwork,
  metresToCampus,
  minutesFor,
  PLACES,
  type Route,
  type Spot,
  startWalk,
  swing,
  toGps,
  turnFor,
  type Walk,
  walkFrom,
} from "../src/index.ts";

const at = (id: string): Spot => {
  const place = findPlace(id);
  if (!place) throw new Error(`No place ${id}`);
  return place.at;
};
const turnsOf = (route: Route) => route.steps.map((step) => step.turn);

/** Spots every few metres along a route, as a phone would report them. */
function stroll({ line }: Route, every: number): Spot[] {
  return line.slice(1).flatMap((end, index) => {
    const start = line[index] as Spot;
    const paces = Math.max(1, Math.ceil(distance(start, end) / every));
    return Array.from({ length: paces }, (_, i): Spot => [start[0] + ((end[0] - start[0]) * (i + 1)) / paces, start[1] + ((end[1] - start[1]) * (i + 1)) / paces]);
  });
}

describe("walks on the real campus", () => {
  it("joins every place to every other, the same length both ways", () => {
    const trips = PLACES.map((place) => walkFrom(place.at));
    for (const [i, from] of PLACES.entries()) {
      for (const [j, to] of PLACES.entries()) {
        if (i === j) continue;
        const there = trips[i]?.metres(to.at) ?? 0;
        const name = `${from.name} to ${to.name}`;
        expect(there, name).toBeGreaterThanOrEqual(distance(from.at, to.at) - 0.01);
        expect(there, name).toBeLessThan(2500);
        expect(Math.abs(there - (trips[j]?.metres(from.at) ?? 0)), name).toBeLessThan(1);
      }
    }
  });

  it("draws a line as long as it promised, from door to door", () => {
    for (const [from, to] of [
      ["hostel-7", "shorbagh-1"],
      ["hostel-11", "hostel-13"],
      ["laxmi", "badminton"],
      ["hot-n-cold", "inner-canteen"],
    ] as const) {
      const route = findRoute(at(from), at(to));
      expect(route.line[0]).toEqual(at(from));
      expect(route.line.at(-1)).toEqual(at(to));
      expect(route.metres).toBeCloseTo(walkFrom(at(from)).metres(at(to)), 3);
      expect(route.steps.reduce((sum, step) => sum + step.metres, 0)).toBeCloseTo(route.metres, 3);
      expect(route.steps[0]?.turn).toBe("start");
      expect(route.steps.at(-1)?.turn).toMatch(/^arrive/);
    }
  });

  it("gives sensible times for walks people know", () => {
    expect(minutesFor(findRoute(at("hostel-7"), at("shorbagh-1")).metres)).toBeGreaterThanOrEqual(20);
    expect(minutesFor(findRoute(at("hostel-7"), at("shorbagh-1")).metres)).toBeLessThanOrEqual(26);
    expect(minutesFor(findRoute(at("shorbagh-1"), at("hot-n-cold")).metres)).toBeLessThanOrEqual(4);
    expect(minutesFor(0)).toBe(1);
  });

  it("names landmarks beside the turns, but never the place people are walking to", () => {
    const route = findRoute(at("shorbagh-1"), at("hot-n-cold"));
    const names = route.steps.map((step) => step.near).filter(Boolean);
    expect(names).toContain("Apni Rasoi");
    for (const from of PLACES.slice(0, 12)) {
      const trip = walkFrom(from.at);
      for (const to of PLACES) expect(trip.route(to.at).steps.map((step) => step.near)).not.toContain(to.name);
    }
  });

  it("does not name one landmark at two turns in a row", () => {
    for (const from of PLACES.slice(0, 12)) {
      const trip = walkFrom(from.at);
      for (const to of PLACES) {
        const names = trip.route(to.at).steps.map((step) => step.near);
        expect(names.some((name, index) => name !== null && name === names[index + 1])).toBe(false);
      }
    }
  });

  it("stays quick enough to run again whenever someone moves", () => {
    findRoute(at("hostel-7"), at("shiv-mandir"));
    const start = performance.now();
    const trip = walkFrom([640, 700]);
    for (const place of PLACES) trip.metres(place.at);
    expect(performance.now() - start).toBeLessThan(250);
  });
});

describe("finding the shortest way", () => {
  /** A 5 by 5 grid of streets, some of them missing, too far apart to cut across. */
  const BLOCK = 120;
  const isStreet = (a: Spot, b: Spot) => (a[0] * 7 + a[1] * 3 + b[0] * 5 + b[1]) % 7 !== 0;
  const corners = Array.from({ length: 25 }, (_, i): Spot => [(i % 5) * BLOCK, Math.floor(i / 5) * BLOCK]);
  const streets = corners.flatMap((a, i) => corners.slice(i + 1).flatMap((b) => (distance(a, b) === BLOCK && isStreet(a, b) ? [`M${a.join(" ")}L${b.join(" ")}`] : [])));
  const grid = makeNetwork([streets.join("")]);

  /** Floyd and Warshall's way: slow, simple and hard to get wrong. */
  const everyWay = () => {
    const best = grid.spots.map((_, i) => grid.spots.map((__, j) => (i === j ? 0 : (grid.links[i]?.find((link) => link.to === j)?.metres ?? Number.POSITIVE_INFINITY))));
    grid.spots.forEach((_, k) => {
      for (const row of best) for (let j = 0; j < row.length; j++) row[j] = Math.min(row[j] as number, (row[k] as number) + (best[k]?.[j] as number));
    });
    return best;
  };

  it("agrees with checking every way there is", () => {
    expect(streets.length).toBeLessThan(40);
    const best = everyWay();
    // Corners cut off from the rest are left out of the network, so there is no way to compare.
    const joined = [...new Set(grid.edges.flat())];
    expect(joined.length).toBeGreaterThan(15);
    for (const i of joined) {
      const trip = walkFrom(grid.spots[i] as Spot, grid);
      for (const j of joined) {
        const to = grid.spots[j] as Spot;
        const shortest = best[i]?.[j] as number;
        expect(trip.metres(to)).toBeCloseTo(shortest, 6);
        expect(trip.route(to).metres).toBeCloseTo(shortest, 6);
      }
    }
  });

  it("starts and ends part of the way along a street", () => {
    const street = makeNetwork(["M0 0L300 0L300 300"]);
    const route = walkFrom([50, 10], street).route([290, 200]);
    expect(route.line).toEqual([
      [50, 10],
      [50, 0],
      [300, 0],
      [300, 200],
      [290, 200],
    ]);
    expect([route.lead, route.tail]).toEqual([10, 10]);
    expect(route.metres).toBe(470);
  });

  it("stays on one street when both ends are beside it", () => {
    const street = makeNetwork(["M0 0L500 0"]);
    expect(walkFrom([100, 5], street).route([400, -5]).line).toEqual([
      [100, 5],
      [100, 0],
      [400, 0],
      [400, -5],
    ]);
  });

  it("does not walk to the road and back for something next door", () => {
    const street = makeNetwork(["M0 0L500 0"]);
    const route = walkFrom([100, 60], street).route([130, 60]);
    expect(route.line).toHaveLength(2);
    expect(route).toMatchObject({ metres: 30, lead: 30 });
    expect(route.steps.map((step) => [step.turn, step.isOpenGround])).toEqual([
      ["start", true],
      ["arrive", false],
    ]);
  });

  it("goes round a building in the way, though not round the one it starts in", () => {
    const street = "M0 0L500 0";
    const wall = "M110 40L120 40L120 90L110 90Z";
    expect(walkFrom([100, 60], makeNetwork([street], wall)).metres([130, 60])).toBeGreaterThan(100);
    const home = "M90 50L110 50L110 70L90 70Z";
    expect(walkFrom([100, 60], makeNetwork([street], home)).metres([130, 60])).toBe(30);
  });

  it("leaves out roads that do not join the rest", () => {
    const split = makeNetwork(["M0 0L200 0L400 0", "M0 90L50 90"]);
    expect(split.edges).toHaveLength(2);
    const route = walkFrom([20, 95], split).route([380, 0]);
    expect(route.lead).toBe(95);
    expect(route.line[1]).toEqual([20, 0]);
  });

  it("still finds a way from far out in the woods", () => {
    const route = walkFrom([250, 900], makeNetwork(["M0 0L500 0"])).route([10, 0]);
    expect(route.lead).toBe(900);
    expect(route.metres).toBe(1140);
  });
});

describe("telling people where to turn", () => {
  it("measures headings clockwise from north, with south down the map", () => {
    expect([headingFrom([0, 0], [0, -9]), headingFrom([0, 0], [9, 0]), headingFrom([0, 0], [0, 9]), headingFrom([0, 0], [-9, 0])]).toEqual([0, 90, 180, 270]);
    expect([swing(350, 20), swing(20, 350), swing(90, 270)]).toEqual([30, -30, -180]);
  });

  it("names a turn by how sharp it is", () => {
    expect([0, -20, 35, -40, 90, -90, 170].map((angle) => turnFor(angle))).toEqual([null, null, "bear-right", "bear-left", "right", "left", "back"]);
  });

  it("only mentions a fork when the other road is just as straight", () => {
    expect(turnFor(20, [-15])).toBe("keep-right");
    expect(turnFor(-10, [15])).toBe("keep-left");
    expect(turnFor(2, [45])).toBeNull();
    expect(turnFor(0, [-15, 15])).toBeNull();
    expect(turnFor(5, [90, -90])).toBeNull();
  });

  const crossing = makeNetwork(["M0 100L100 100L200 100", "M100 0L100 100L100 200"]);
  it("says left and right the way a walker sees them", () => {
    const from = walkFrom([0, 100], crossing);
    expect(turnsOf(from.route([100, 0]))).toEqual(["start", "left", "arrive"]);
    expect(turnsOf(from.route([100, 200]))).toEqual(["start", "right", "arrive"]);
    expect(turnsOf(from.route([200, 100]))).toEqual(["start", "arrive"]);
    expect(from.route([100, 0]).steps[1]).toMatchObject({ at: [100, 100], along: 100, metres: 100, heading: 0 });
  });

  it("keeps quiet when a road bends with no other way to go", () => {
    expect(turnsOf(walkFrom([0, 0], makeNetwork(["M0 0L200 0L200 200"])).route([200, 200]))).toEqual(["start", "arrive"]);
  });

  it("treats a staggered crossing as straight on", () => {
    const stagger = makeNetwork(["M0 0L200 0", "M100 -150L100 0", "M108 0L108 150"]);
    expect(turnsOf(walkFrom([100, -150], stagger).route([108, 150]))).toEqual(["start", "arrive"]);
  });

  it("says when to join and leave the road, and which side a door is on", () => {
    const street = makeNetwork(["M0 0L500 0"]);
    const route = walkFrom([100, 40], street).route([400, 50]);
    expect(route.steps.map(({ turn, isOpenGround }) => [turn, isOpenGround])).toEqual([
      ["start", true],
      ["right", false],
      ["right", true],
      ["arrive", false],
    ]);
    const trip = walkFrom([0, 0], street);
    expect(turnsOf(trip.route([400, 8]))).toEqual(["start", "arrive-right"]);
    expect(turnsOf(trip.route([400, -8]))).toEqual(["start", "arrive-left"]);
  });
});

describe("following someone", () => {
  const route = findRoute(at("shorbagh-1"), at("hot-n-cold"));

  it("counts down to each turn and ends at zero", () => {
    let along = 0;
    let next = 0;
    for (const spot of stroll(route, 5)) {
      const progress = follow(route, spot, along);
      expect(progress.off).toBeLessThan(0.01);
      expect(progress.along).toBeGreaterThanOrEqual(along - 0.01);
      expect(progress.next).toBeGreaterThanOrEqual(next);
      expect(progress.along + progress.left).toBeCloseTo(route.metres, 3);
      ({ along, next } = progress);
    }
    expect(next).toBe(route.steps.length - 1);
    expect(follow(route, at("hot-n-cold"), along)).toMatchObject({ left: 0, toNext: 0 });
  });

  it("does not jump ahead where a route comes back past itself", () => {
    const loop: Route = {
      line: [
        [0, 0],
        [200, 0],
        [200, 6],
        [0, 6],
      ],
      metres: 406,
      lead: 0,
      tail: 0,
      steps: [],
    };
    expect(follow({ ...loop, steps: route.steps }, [20, 4], 15).along).toBeCloseTo(20);
    expect(follow({ ...loop, steps: route.steps }, [20, 2], 380).along).toBeCloseTo(386);
  });

  it("turns the map to face the way ahead, up to the last step", () => {
    const corner: Route = {
      ...route,
      line: [
        [0, 0],
        [100, 0],
        [100, 100],
      ],
      metres: 200,
    };
    expect(headingAt(corner, 10)).toBe(90);
    expect(headingAt(corner, 100)).toBe(180);
    expect(headingAt(corner, 200)).toBe(180);
  });

  const walkAlong = (walk: Walk, spots: readonly Spot[], accuracy = 10) => spots.reduce((now, spot) => continueWalk(now, spot, accuracy), walk);

  it("arrives when the place is reached, and then stays arrived", () => {
    const start = startWalk(at("hostel-7"), at("fujiya"));
    expect(start.hasArrived).toBe(false);
    const end = walkAlong(start, stroll(start.route, 8));
    expect(end).toMatchObject({ hasArrived: true, reroutes: 0 });
    expect(continueWalk(end, at("shiv-mandir"), 5)).toBe(end);
    expect(startWalk(at("fujiya"), at("fujiya")).hasArrived).toBe(true);
  });

  it("forgives one bad reading, and finds a new way after two", () => {
    const start = startWalk(at("hostel-1"), at("ncc-ground"));
    const strayed: Spot = [at("hostel-1")[0] - 60, at("hostel-1")[1] - 70];
    const once = continueWalk(start, strayed, 10);
    expect(once).toMatchObject({ strays: 1, reroutes: 0 });
    expect(once.route).toBe(start.route);
    expect(continueWalk(once, at("hostel-1"), 10)).toMatchObject({ strays: 0, reroutes: 0 });
    const twice = continueWalk(once, strayed, 10);
    expect(twice).toMatchObject({ strays: 0, reroutes: 1 });
    expect(twice.route.line[0]).toEqual(strayed);
    expect(twice.route.line.at(-1)).toEqual(at("ncc-ground"));
  });

  it("gives a poor reading more room", () => {
    const street: Walk = startWalk(at("hostel-1"), at("ncc-ground"));
    const middle = street.route.line[2] as Spot;
    const beside: Spot = [middle[0] + 42, middle[1] + 10];
    expect(continueWalk(street, beside, 5).strays).toBe(1);
    expect(continueWalk(street, beside, 40).strays).toBe(0);
  });
});

describe("between the map and GPS", () => {
  it("goes there and back", () => {
    for (const place of PLACES) {
      const { lat, lon } = toGps(place.at);
      expect(locate(lat, lon)).toEqual(place.at);
    }
  });
  it("knows how far away someone is", () => {
    const { lat, lon } = toGps([700, 900]);
    expect(metresToCampus(lat, lon)).toBe(0);
    // Ranchi Junction station, 14 km south-west.
    expect(metresToCampus(23.3494, 85.3344) / 1000).toBeGreaterThan(10);
    expect(metresToCampus(23.3494, 85.3344) / 1000).toBeLessThan(16);
  });
  it("boxes a route", () => {
    expect(
      boxOf([
        [5, 9],
        [1, 20],
      ]),
    ).toEqual([1, 9, 5, 20]);
  });
});
