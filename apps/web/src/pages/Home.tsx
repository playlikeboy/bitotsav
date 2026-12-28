import type { FestEvent } from "@bitotsav/shared";
import { Link } from "react-router";
import { CombWall } from "../art/CombWall.tsx";
import { Creature } from "../art/Creature.tsx";
import { SPECIES } from "../art/creatures.ts";
import { GameCards } from "../components/GameCards.tsx";
import { Install } from "../components/Install.tsx";
import { useTitle } from "../components/parts.tsx";
import { ago, dayLabel, daysToGo, festDates, useEvents, useNow } from "../lib/fest.ts";
import "../styles/home.css";

function Hero() {
  const { data: now } = useNow();
  const settings = now?.settings;
  const dates = settings && festDates(settings);
  const left = daysToGo(settings?.startDate);
  return (
    <CombWall>
      <div className="wall-words">
        <h1>
          <span className="wordmark" lang="hi">
            बिटोत्सव
          </span>
          <span className="sr-only">Bitotsav, the cultural fest of BIT Mesra</span>
        </h1>
        <div className="wall-lede">
          <p>
            <strong>BIT Mesra’s cultural fest.</strong> Three days of music, theatre, dance and competitions on a campus in the forest outside Ranchi.{" "}
            {dates ? `${dates}.` : "The 2027 dates are not out yet."}
            {left && ` ${left} ${left === 1 ? "day" : "days"} to go.`}
          </p>
          <div className="row">
            <Link to="/pass" className="btn">
              Get your pass
            </Link>
            <Link to="/events" className="btn btn-quiet">
              See the events
            </Link>
          </div>
        </div>
      </div>
      <div className="wall-walk" aria-hidden="true">
        {SPECIES.map((species) => (
          <Creature key={species} seed={`home-${species}`} species={species} />
        ))}
      </div>
    </CombWall>
  );
}

function News() {
  const { data: now } = useNow();
  const latest = now?.announcements[0];
  if (!latest) return null;
  return (
    <section className="band" aria-label="Latest announcement">
      <div className="band-in">
        <div className="notice notice-haldi">
          <h2>{latest.title}</h2>
          {latest.body && <p>{latest.body}</p>}
          <p className="small muted">{ago(latest.createdAt)}</p>
        </div>
      </div>
    </section>
  );
}

const isFlagship = (event: FestEvent) => event.category === "Flagship" && event.status !== "cancelled";

function Flagships() {
  const { data: events } = useEvents();
  const { data: now } = useNow();
  const flagships = events?.filter(isFlagship) ?? [];
  return (
    <section className="band">
      <div className="band-in">
        <div className="stack">
          <h2>On the main stage</h2>
          <p className="muted">
            {events ? `Another ${events.length - flagships.length} events run alongside them. ` : ""}
            {!now?.settings.startDate && "This is the Bitotsav ’26 line-up. The new one replaces it here as soon as it is ready."}
          </p>
        </div>
        <ul className="headline-list">
          {flagships.map((event) => (
            <li key={event.id}>
              <Link to={`/events/${event.id}`}>
                <strong>{event.name}</strong>
                <span className="muted">{dayLabel(event.day, now?.settings.startDate)}</span>
                <p className="muted">{event.about}</p>
              </Link>
            </li>
          ))}
        </ul>
        <p>
          <Link to="/events">See all events by day</Link>
        </p>
      </div>
    </section>
  );
}

const PassWays = () => (
  <section className="band band-dark">
    <div className="band-in split">
      <div className="stack">
        <h2>Your phone is your pass</h2>
        <p>
          The code on your screen changes every 15 seconds and only your phone can make it, so a screenshot will not get anyone in. It works with no signal at the gate.
        </p>
        <p>Your pass also draws you an animal. It joins everyone else’s on the wall.</p>
        <div className="row">
          <Link to="/pass" className="btn">
            Get your pass
          </Link>
        </div>
      </div>
      <div className="ways">
        <div>
          <h3>Phone dead?</h3>
          <p className="muted">Write down your eight-character code. Read it out at the gate with your college ID.</p>
        </div>
        <div>
          <h3>No smartphone?</h3>
          <p className="muted">The help desk can link a printed wristband to your pass. The gate scans that instead.</p>
        </div>
        <div>
          <h3>New phone?</h3>
          <p className="muted">Sign in on it and move your pass. The old phone stops working at once.</p>
        </div>
      </div>
    </div>
  </section>
);

const Practical = () => (
  <section className="band">
    <div className="band-in split split-wide">
      <h2>Before you come</h2>
      <dl className="rows facts">
        <div>
          <dt>Who can come</dt>
          <dd>Day events are open to all colleges. In 2026 the night shows were only for students living on the main campus.</dd>
        </div>
        <div>
          <dt>Taking part</dt>
          <dd>
            Start a <Link to="/squad">squad</Link> of up to eight people from one college. Everyone can be in one squad. Points go to the squad.
          </dd>
        </div>
        <div>
          <dt>Getting around</dt>
          <dd>
            The campus is about two kilometres end to end. The <Link to="/map">map</Link> works offline and tells you how long the walk is.
          </dd>
        </div>
        <div>
          <dt>What to bring</dt>
          <dd>Your college ID, a charged phone and a water bottle.</dd>
        </div>
        <div>
          <dt>On your phone</dt>
          <dd>
            <Install />
          </dd>
        </div>
      </dl>
    </div>
  </section>
);

export default function Home() {
  useTitle("Bitotsav, the BIT Mesra cultural fest");
  return (
    <>
      <Hero />
      <div className="teeth" />
      <News />
      <Flagships />
      <PassWays />
      <section className="band">
        <div className="band-in">
          <h2>Play between events</h2>
          <GameCards />
        </div>
      </section>
      <Practical />
    </>
  );
}
