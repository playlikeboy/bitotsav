import { googleMapsUrl, metresText, type Place } from "@bitotsav/shared";
import type { Whereabouts } from "../../lib/whereabouts.ts";

/** Worse than this, the phone may put someone on the wrong road. */
export const ROUGH_METRES = 60;
const FAR_METRES = 20_000;
const farText = (metres: number): string => (metres > FAR_METRES ? `${Math.round(metres / 1000)} km` : metresText(metres));

interface WhereNoteProps {
  whereabouts: Whereabouts;
  /** The place people want to reach, for handing over to Google Maps. */
  to: Place | null;
}

/** Says in plain words why the map does not know, or is not sure, where someone is. */
export function WhereNote({ whereabouts: { where, start }, to }: WhereNoteProps) {
  if (where.state === "looking") return <p role="status">Finding you…</p>;
  if (where.state === "denied" || where.state === "none") {
    return (
      <div className="notice notice-bad" role="status">
        <p>
          {where.state === "denied"
            ? "This page is not allowed to see your location. Allow it in your browser's settings for this site, or choose where you start from the list."
            : "Your phone cannot tell where it is. Turn on location, step outside for a clearer sky, or choose where you start from the list."}
        </p>
        <button type="button" className="link" onClick={start}>
          Try again
        </button>
      </div>
    );
  }
  if (where.state === "away") {
    return (
      <div className="notice" role="status">
        <p>Your phone places you {farText(where.metres)} outside the campus map, so walking directions start once you get here.</p>
        {to && (
          <a className="btn btn-small" href={googleMapsUrl(to.at, where.metres)} target="_blank" rel="noopener noreferrer">
            Open in Google Maps
          </a>
        )}
      </div>
    );
  }
  if (where.state === "found" && where.accuracy > ROUGH_METRES) {
    return (
      <p className="notice" role="status">
        Your phone is only sure to about {metresText(where.accuracy)}. It gets better outside.
      </p>
    );
  }
  return null;
}
