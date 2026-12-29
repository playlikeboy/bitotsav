import { SQUAD_MAX, type SquadView } from "@bitotsav/shared";
import { type FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Failure, Field, Loading, Notice, Page, SignedIn } from "../components/parts.tsx";
import { api } from "../lib/api.ts";
import { dayLabel, timeRange, useEvents, useMe, useNow, useSquad } from "../lib/fest.ts";
import { setData, useAction } from "../lib/store.ts";

function StartOrJoin() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [code, setCode] = useState(params.get("join") ?? "");
  const next = params.get("next");
  const arrive = (squad: SquadView) => {
    setData("/squad", squad);
    if (next?.startsWith("/events/")) void navigate(next, { replace: true });
  };
  const start = useAction(async () => arrive(await api<SquadView>("/squad", { method: "POST", body: { name } })));
  const join = useAction(async () => arrive(await api<SquadView>("/squad/join", { method: "POST", body: { code } })));
  const submit = (run: () => Promise<boolean>) => (event: FormEvent) => {
    event.preventDefault();
    void run();
  };
  return (
    <div className="stack-l">
      <form className="stack" onSubmit={submit(join.run)}>
        <h2>Join a friend’s squad</h2>
        <Field
          label="Squad code"
          className="code-input"
          required
          maxLength={6}
          autoCapitalize="characters"
          autoComplete="off"
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          hint="Six letters and numbers. Your squad leader has it."
        />
        <Failure error={join.error} />
        <button type="submit" className="btn" aria-busy={join.isBusy} disabled={join.isBusy || code.trim().length !== 6}>
          Join squad
        </button>
      </form>
      <form className="stack" onSubmit={submit(start.run)}>
        <h2>Start your own</h2>
        <Field
          label="Squad name"
          required
          minLength={2}
          maxLength={32}
          value={name}
          onChange={(event) => setName(event.target.value)}
          hint="Shown on the leaderboard and read out on stage."
        />
        <Failure error={start.error} />
        <button type="submit" className="btn btn-quiet" aria-busy={start.isBusy} disabled={start.isBusy || name.trim().length < 2}>
          Start squad
        </button>
      </form>
    </div>
  );
}

function Invite({ squad }: { squad: SquadView }) {
  const [isCopied, setIsCopied] = useState(false);
  if (!squad.code) return null;
  const link = `${location.origin}/squad?join=${squad.code}`;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: `Join ${squad.name} at Bitotsav`, url: link });
      else {
        await navigator.clipboard.writeText(link);
        setIsCopied(true);
      }
    } catch {
      // The person closed the share sheet.
    }
  };
  return (
    <div className="enter-code on-haldi stack">
      <p>Your friends join with this code</p>
      <p className="ticket-code">{squad.code}</p>
      <div>
        <button type="button" className="btn btn-small" onClick={() => void share()}>
          {isCopied ? "Link copied" : "Share the link"}
        </button>
      </div>
    </div>
  );
}

function YourSquad({ squad }: { squad: SquadView }) {
  const { data: me } = useMe();
  const { data: events } = useEvents();
  const { data: now } = useNow();
  const remove = useAction(async (id: string) => {
    const left = await api<SquadView | null>(`/squad/members/${id}`, { method: "DELETE" });
    setData("/squad", id === me?.id ? null : left);
  });
  const isLeader = squad.leaderId === me?.id;
  const entered = squad.entries.map((entry) => ({ entry, event: events?.find((event) => event.id === entry.eventId) }));

  return (
    <div className="stack-l">
      {isLeader && squad.members.length < SQUAD_MAX && <Invite squad={squad} />}
      <section className="stack">
        <div className="spread">
          <h2>People</h2>
          <p className="muted">
            {squad.members.length} of {SQUAD_MAX}
          </p>
        </div>
        <ul className="rows">
          {squad.members.map((member) => (
            <li key={member.id} className="spread">
              <span>
                {member.name}
                {member.id === squad.leaderId && <span className="muted"> (leader)</span>}
              </span>
              {(isLeader || member.id === me?.id) && !(member.id === squad.leaderId && squad.members.length > 1) && (
                <button type="button" className="link" disabled={remove.isBusy} onClick={() => void remove.run(member.id)}>
                  {member.id === squad.leaderId ? "Close the squad" : member.id === me?.id ? "Leave" : `Remove ${member.name.split(" ")[0]}`}
                </button>
              )}
            </li>
          ))}
        </ul>
        <Failure error={remove.error} />
      </section>
      <section className="stack">
        <h2>Events you are in</h2>
        {entered.length ? (
          <ul className="rows">
            {entered.map(({ entry, event }) => (
              <li key={entry.eventId}>
                <Link to={`/events/${entry.eventId}`}>{event?.name ?? entry.eventId}</Link>
                {event && (
                  <p className="muted">
                    {dayLabel(event.day, now?.settings.startDate)}, {timeRange(event)}, {event.venue}
                  </p>
                )}
                <p>{entry.memberIds.map((id) => squad.members.find((member) => member.id === id)?.name).join(", ")}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            None yet. <Link to="/events">Pick an event</Link>
            {!isLeader && " and ask your squad leader to enter it"}.
          </p>
        )}
      </section>
    </div>
  );
}

function SquadBody() {
  const { data: squad, error, reload } = useSquad();
  if (squad === undefined) return <Page title="Your squad">{error ? <Failure error={error} onRetry={reload} /> : <Loading />}</Page>;
  if (!squad) {
    return (
      <Page title="Your squad" isNarrow lede={`Up to ${SQUAD_MAX} people from one college. Squads enter events and win points together.`}>
        <StartOrJoin />
      </Page>
    );
  }
  return (
    <Page title={squad.name} isNarrow lede={squad.points ? `${squad.points} points so far` : undefined}>
      {error && <Notice>You are seeing the saved copy. It updates when you have signal.</Notice>}
      <YourSquad squad={squad} />
    </Page>
  );
}

export default function SquadPage() {
  return (
    <SignedIn needsProfile>
      <SquadBody />
    </SignedIn>
  );
}
