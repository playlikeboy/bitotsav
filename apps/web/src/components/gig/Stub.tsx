import type { FestEvent } from "@bitotsav/shared";
import { Link } from "react-router";
import { dayLabel, teamSize, timeRange } from "../../lib/fest.ts";
import { isDayEvent } from "../../lib/show.ts";
import { SaveButton } from "../EventRow.tsx";

/** When, where and who, on a torn-off gig ticket. It is not a pass, so it carries no code. */
export const Stub = ({ event, startDate }: { event: FestEvent; startDate: string | null | undefined }) => (
  <section className="stub on-paper" aria-label="When and where">
    <dl>
      <div className="stub-when">
        <dt className="sr-only">When</dt>
        <dd>
          <strong>{dayLabel(event.day, startDate)}</strong>
          <span>{timeRange(event)}</span>
        </dd>
      </div>
      <div className="stub-where">
        <dt>Where</dt>
        <dd>
          {event.venue}
          {event.placeId && (
            <span className="row">
              <Link to={`/map?place=${event.placeId}`}>Show on map</Link>
              <Link to={`/map?place=${event.placeId}&from=me`}>Walk there</Link>
            </span>
          )}
        </dd>
      </div>
      <div>
        <dt>Team</dt>
        <dd>{teamSize(event)}</dd>
      </div>
      <div>
        <dt>Run by</dt>
        <dd>{event.organizer}</dd>
      </div>
      {!event.points && (
        <div>
          <dt>Points</dt>
          <dd>Set by the prize</dd>
        </div>
      )}
    </dl>
    <div className="stub-tear">
      {isDayEvent(event) && event.status !== "cancelled" && <p>No pass needed. Walk in with your college ID.</p>}
      <SaveButton event={event} isNamed />
    </div>
  </section>
);
