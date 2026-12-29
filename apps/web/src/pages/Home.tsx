import type { FestEvent } from "@bitotsav/shared";
import { lazy, useCallback, useRef, useState } from "react";
import { Link } from "react-router";
import { Bloom, FEST_DAYS } from "../art/Bloom.tsx";
import { GameCards } from "../components/GameCards.tsx";
import { Hero } from "../components/Hero.tsx";
import { Install } from "../components/Install.tsx";
import { PalashStory } from "../components/PalashStory.tsx";
import { useTitle } from "../components/parts.tsx";
import { Scenery } from "../components/Scenery.tsx";
import { ago, dayLabel, useEvents, useNow } from "../lib/fest.ts";
import { useIsNear } from "../lib/near.ts";
import { shouldPlayFilm } from "../lib/opening.ts";
import "../styles/home.css";

const NightScene = lazy(() => import("../film/NightScene.tsx"));

const ThreeDays = () => (
  <section className="band on-palash days">
    <div className="band-in">
      <div className="split split-wide">
        <h2>The fest opens like the flower, one stage a day</h2>
        <p className="large">
          Jungle ki Aag, the forest on fire, is another name for palash, the state flower of Jharkhand. It is also what we say about news that spreads fast.
        </p>
      </div>
      <ol className="opening">
        {FEST_DAYS.map((day, index) => (
          <li key={day.stage}>
            <Bloom stage={day.stage} isCombed />
            <h3>
              <span className="theme-word" lang="hi">
                {day.hindi}
              </span>{" "}
              {day.name}
            </h3>
            <p>
              Day {index + 1}, {day.means}
            </p>
          </li>
        ))}
      </ol>
    </div>
  </section>
);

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

function AfterDark() {
  const scene = useRef<HTMLDivElement>(null);
  const isNear = useIsNear(scene);
  return (
    <section className="on-deep">
      <div ref={scene} className="night">
        <Scenery>{isNear && <NightScene />}</Scenery>
      </div>
      <div className="band after-dark">
        <div className="band-in split">
          <div className="stack">
            <h2>After dark, bring a night pass</h2>
            <p>Day events need no pass. Walk in with your college ID.</p>
            <p>The night shows do need one. Students who live in the main campus hostels can make it, and so can people the team has added to the list.</p>
            <p>
              The code on your screen changes every 15 seconds and only your phone can make it, so a screenshot will not get anyone in. It works with no signal at the
              gate.
            </p>
            <div className="row">
              <Link to="/pass" className="btn">
                Make your night pass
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
      </div>
    </section>
  );
}

const Practical = () => (
  <section className="band">
    <div className="band-in split split-wide">
      <h2>Before you come</h2>
      <dl className="rows facts">
        <div>
          <dt>Who can come</dt>
          <dd>
            Day events are open to all colleges, and nobody needs a pass. The night shows are for students of the main campus hostels and people on the team’s list.
          </dd>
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
  const [isOpen, setIsOpen] = useState(() => !shouldPlayFilm());
  const open = useCallback(() => setIsOpen(true), []);
  return (
    <>
      <Hero onOpen={open} />
      <div className="teeth" />
      <News />
      <PalashStory isWaiting={!isOpen} />
      <ThreeDays />
      <div className="teeth" />
      <Flagships />
      <AfterDark />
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
