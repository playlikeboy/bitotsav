import type { FestEvent } from "@bitotsav/shared";
import { Link } from "react-router";
import { dayLabel } from "../../lib/fest.ts";
import { alsoOn } from "../../lib/show.ts";

/** A line-up poster, the way festivals print them: the big names big. */
export function AlsoOn({ event, events, startDate }: { event: FestEvent; events: readonly FestEvent[]; startDate: string | null | undefined }) {
  const others = alsoOn(event, events);
  if (!others.length) return null;
  return (
    <section className="lineup on-palash">
      <h2>Also on {dayLabel(event.day, startDate)}</h2>
      <ul>
        {others.map((other) => (
          <li key={other.id} data-size={other.category}>
            <Link to={`/events/${other.id}`}>{other.name}</Link>
          </li>
        ))}
      </ul>
      <Link to="/events" className="btn">
        See all events
      </Link>
    </section>
  );
}
