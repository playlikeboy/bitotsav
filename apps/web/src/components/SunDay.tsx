import type { FestEvent } from "@bitotsav/shared";
import { type CSSProperties, lazy, useRef, useState } from "react";
import { Link } from "react-router";
import { dayLabel, timeRange, useEvents, useNow } from "../lib/fest.ts";
import { useIsNear } from "../lib/near.ts";
import { clockAt, crowdOfDay, eventsAt, FIRST_MINUTE, LAST_MINUTE, MINUTE_STEP, orbAt, SUNSET, shareOf } from "../lib/sun.ts";
import { useSunDrag } from "../lib/sunDrag.ts";
import { Choices } from "./parts.tsx";
import { Scenery } from "./Scenery.tsx";
import "../styles/film.css";
import "../styles/landing.css";

const DayScene = lazy(() => import("../film/DayScene.tsx"));

/** Late morning, when the most is on. */
const OPENS_AT = 10 * 60 + 30;
const HOURS = [9, 12, 15, 18, 21, 24] as const;
const FEST_DAYS_USUALLY = 3;

const countText = (count: number) => (count === 0 ? "nothing on" : `${count} ${count === 1 ? "event" : "events"} on`);

interface SkyProps {
  minute: number;
  onChange: (minute: number) => void;
  count: number;
}

/** The whole picture is the slider, and the sun is its handle. The input in it is for the keyboard and for screen readers. */
function Sky({ minute, onChange, count }: SkyProps) {
  const picture = useRef<HTMLDivElement>(null);
  const isNear = useIsNear(picture);
  const { height } = orbAt(minute);
  const drag = useSunDrag(onChange);
  return (
    <div ref={picture} className="sun-sky" role="presentation" {...drag} style={{ "--along": shareOf(minute), "--up": height } as CSSProperties}>
      <Scenery>{isNear && <DayScene share={shareOf(minute)} />}</Scenery>
      <span className="sun-hint" aria-hidden="true" />
      <input
        type="range"
        aria-label="Time of day"
        aria-valuetext={`${clockAt(minute)}, ${countText(count)}`}
        min={FIRST_MINUTE}
        max={LAST_MINUTE - MINUTE_STEP}
        step={MINUTE_STEP}
        value={minute}
        onChange={(change) => onChange(Number(change.target.value))}
      />
    </div>
  );
}

/** How much is on through the day, as teeth of a comb. The taller the tooth, the more there is. */
function Teeth({ crowd, minute }: { crowd: readonly number[]; minute: number }) {
  const most = Math.max(1, ...crowd);
  const now = (minute - FIRST_MINUTE) / MINUTE_STEP;
  return (
    <div className="sun-day" aria-hidden="true">
      <div className="sun-teeth">
        {crowd.map((count, step) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: each tooth is a fixed quarter of an hour
          <span key={step} data-now={step === now || undefined} style={{ "--tall": count / most } as CSSProperties} />
        ))}
      </div>
      <div className="sun-hours">
        {HOURS.map((hour) => (
          <span key={hour} style={{ "--along": shareOf(hour * 60) } as CSSProperties}>
            {hour === 12 ? "noon" : hour === 24 ? "midnight" : clockAt(hour * 60)}
          </span>
        ))}
      </div>
    </div>
  );
}

function Programme({ events, minute }: { events: readonly FestEvent[]; minute: number }) {
  if (!events.length) {
    return minute >= SUNSET ? (
      <p className="large">
        After sunset the night shows take over in the arena. For those you need a <Link to="/pass">night pass</Link>.
      </p>
    ) : (
      <p className="large">
        Nothing is on right now. Find <Link to="/map">something to eat</Link>, or <Link to="/play">play a game</Link>.
      </p>
    );
  }
  const headline = events.filter((event) => event.category === "Flagship");
  const others = events.filter((event) => event.category !== "Flagship");
  return (
    <div className="sun-events">
      {headline.map((event) => (
        <Link key={event.id} to={`/events/${event.id}`} className="sun-headline">
          <strong>{event.name}</strong>
          <span>{event.about}</span>
          <span className="muted">
            {timeRange(event)}, {event.venue}
          </span>
        </Link>
      ))}
      {others.length > 0 && (
        <ul className="sun-others">
          {others.map((event) => (
            <li key={event.id}>
              <Link to={`/events/${event.id}`}>{event.name}</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One day of the fest. Drag the sun across the sky, and the page shows what is on at that hour. */
export function SunDay() {
  const { data: events = [] } = useEvents();
  const { data: now } = useNow();
  const [day, setDay] = useState(1);
  const [minute, setMinute] = useState(OPENS_AT);
  const startDate = now?.settings.startDate;
  const days = Array.from({ length: now?.settings.days ?? FEST_DAYS_USUALLY }, (_, index) => ({
    value: String(index + 1),
    label: dayLabel(index + 1, startDate),
  }));
  const on = eventsAt(events, day, minute);
  return (
    <section className="sun">
      <div className="band-in sun-head">
        <h2>Drag the sun to see what’s on</h2>
        <Choices label="Day" options={days} value={String(day)} onChange={(next) => setDay(Number(next))} />
      </div>
      <Sky minute={minute} onChange={setMinute} count={on.length} />
      <Teeth crowd={crowdOfDay(events, day)} minute={minute} />
      <div className="band-in sun-now">
        <p className="sun-clock">
          {clockAt(minute)}
          {on.length > 0 && <span>{countText(on.length)}</span>}
        </p>
        {events.length > 0 && <Programme events={on} minute={minute} />}
      </div>
      <p className="band-in sun-note">
        <span className="muted">{!startDate && "This is the Bitotsav ’26 line-up. The new one replaces it here as soon as it is ready."}</span>
        <Link to="/events">See all {events.length || ""} events</Link>
      </p>
    </section>
  );
}
