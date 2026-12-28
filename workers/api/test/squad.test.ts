import { type FestEvent, SQUAD_MAX, type SquadView } from "@bitotsav/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { call, type Person, person } from "./helpers.ts";

let events: FestEvent[];
let names = 0;
beforeAll(async () => {
  events = (await call<FestEvent[]>("/events")).data;
});

const pick = (test: (event: FestEvent) => boolean) => events.find(test) as FestEvent;
const start = async (leader: Person) => (await leader.send<SquadView>("POST", "/squad", { name: `Squad ${++names}` })).data;
async function squadOf(size: number) {
  const leader = await person();
  const squad = await start(leader);
  const others: Person[] = [];
  for (let i = 1; i < size; i++) {
    const member = await person();
    await member.send("POST", "/squad/join", { code: squad.code });
    others.push(member);
  }
  return { leader, others, squad, everyone: [leader, ...others] };
}

describe("squads", () => {
  it("lets a leader start one and friends join with the code", async () => {
    const { leader, others } = await squadOf(3);
    const seen = await leader.get<SquadView>("/squad");
    expect(seen.data.members).toHaveLength(3);
    expect(seen.data.code).toMatch(/^[2-9A-HJKMNP-Z]{6}$/);
    expect((await (others[0] as Person).get<SquadView>("/squad")).data.code).toBeNull();
  });

  it("allows one squad per person and unique names in any letter case", async () => {
    const { leader, squad } = await squadOf(1);
    expect((await leader.send("POST", "/squad", { name: "Second squad" })).error?.code).toBe("in_squad");
    const other = await person();
    expect((await other.send("POST", "/squad", { name: squad.name.toUpperCase() })).error?.code).toBe("name_taken");
    expect((await leader.send("POST", "/squad/join", { code: squad.code })).error?.code).toBe("in_squad");
  });

  it("never grows past the limit, even when people join together", async () => {
    const { leader, squad } = await squadOf(1);
    const crowd = await Promise.all(Array.from({ length: SQUAD_MAX + 3 }, () => person()));
    const replies = await Promise.all(crowd.map((someone) => someone.send("POST", "/squad/join", { code: squad.code })));
    expect(replies.filter((reply) => reply.status === 200)).toHaveLength(SQUAD_MAX - 1);
    expect((await leader.get<SquadView>("/squad")).data.members).toHaveLength(SQUAD_MAX);
  });

  it("keeps a squad to one college, and nobody can fake being from BIT", async () => {
    const { squad } = await squadOf(1);
    for (const college of ["XISS Ranchi", "BIT Mesra"]) {
      const visitor = await person({ isBit: false, college });
      expect((await visitor.send("POST", "/squad/join", { code: squad.code })).error?.code).toBe("other_college");
    }
  });

  it("fixes the college once a visitor is in a squad", async () => {
    const visitor = await person({ isBit: false, college: "NIT Jamshedpur" });
    await start(visitor);
    const { data } = await visitor.send<{ college: string }>("PUT", "/me", { name: "New Name", phone: "9876543210", college: "Somewhere else" });
    expect(data.college).toBe("NIT Jamshedpur");
  });

  it("only lets the leader remove others, and anyone leave", async () => {
    const { leader, others } = await squadOf(3);
    const [first, second] = others as [Person, Person];
    expect((await first.send("DELETE", `/squad/members/${second.id}`)).error?.code).toBe("leader_only");
    expect((await first.send("DELETE", `/squad/members/${first.id}`)).status).toBe(200);
    expect((await leader.send("DELETE", `/squad/members/${leader.id}`)).error?.code).toBe("leads_squad");
    expect((await leader.send("DELETE", `/squad/members/${second.id}`)).status).toBe(200);
    expect((await leader.send("DELETE", `/squad/members/${leader.id}`)).status).toBe(200);
    expect((await leader.get("/squad")).data).toBeNull();
  });
});

describe("entering events", () => {
  it("checks the team size", async () => {
    const event = pick((candidate) => candidate.teamMin === 2 && candidate.teamMax === 2);
    const { leader, everyone } = await squadOf(3);
    const enter = (people: Person[]) => leader.send("PUT", `/squad/events/${event.id}`, { memberIds: people.map((one) => one.id) });
    expect((await enter(everyone.slice(0, 1))).error?.code).toBe("team_size");
    expect((await enter(everyone)).error?.code).toBe("team_size");
    expect((await enter([leader, leader])).error?.code).toBe("team_size");
    expect((await enter(everyone.slice(0, 2))).status).toBe(200);
  });

  it("only accepts members of the squad, entered by its leader", async () => {
    const event = pick((candidate) => candidate.teamMin === 1);
    const { leader, others } = await squadOf(2);
    const stranger = await person();
    expect((await leader.send("PUT", `/squad/events/${event.id}`, { memberIds: [stranger.id] })).error?.code).toBe("not_member");
    const member = others[0] as Person;
    expect((await member.send("PUT", `/squad/events/${event.id}`, { memberIds: [member.id] })).error?.code).toBe("leader_only");
    expect((await leader.send("PUT", "/squad/events/no-such-event", { memberIds: [leader.id] })).status).toBe(404);
  });

  it("warns about clashes without blocking them", async () => {
    const solo = events.filter((event) => event.teamMin === 1);
    const pair = solo.flatMap((a) => solo.map((b) => [a, b] as const)).find(([a, b]) => a.id !== b.id && a.day === b.day && a.startsAt === b.startsAt);
    if (!pair) throw new Error("The seed data has no clashing solo events");
    const { leader } = await squadOf(1);
    await leader.send("PUT", `/squad/events/${pair[0].id}`, { memberIds: [leader.id] });
    const { data } = await leader.send<{ clashes: string[] }>("PUT", `/squad/events/${pair[1].id}`, { memberIds: [leader.id] });
    expect(data.clashes).toEqual([pair[0].name]);
  });

  it("protects a line-up until the leader changes it", async () => {
    const event = pick((candidate) => candidate.teamMin === 1);
    const { leader, others } = await squadOf(2);
    const member = others[0] as Person;
    await leader.send("PUT", `/squad/events/${event.id}`, { memberIds: [member.id] });
    expect((await member.send("DELETE", `/squad/members/${member.id}`)).error?.code).toBe("in_event");
    expect((await member.send("DELETE", "/me")).error?.code).toBe("in_event");
    expect((await leader.send("DELETE", "/me")).error?.code).toBe("leads_squad");
    await leader.send("DELETE", `/squad/events/${event.id}`);
    expect((await member.send("DELETE", `/squad/members/${member.id}`)).status).toBe(200);
  });
});
