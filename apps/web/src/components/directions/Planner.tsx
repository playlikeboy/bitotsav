import { metresText, minutesFor, PLACES, type Place, type Route, type Spot } from "@bitotsav/shared";
import { useEffect, useRef, useState } from "react";
import type { Whereabouts } from "../../lib/whereabouts.ts";
import { Icon } from "../icons.tsx";
import { StepList } from "./StepList.tsx";
import { WhereNote } from "./WhereNote.tsx";

/** A walk starts at a place, or wherever the phone is. */
export type Start = "me" | Place;

const GROUPS: readonly { kind: Place["kind"]; label: string }[] = [
  { kind: "venue", label: "Stages" },
  { kind: "food", label: "Food" },
  { kind: "help", label: "Cash and help" },
  { kind: "landmark", label: "Landmarks" },
  { kind: "hostel", label: "Hostels" },
];

/** The place at the other end stays in the list, but nobody walks from a place to itself. */
const PlaceOptions = ({ taken }: { taken: string | null }) =>
  GROUPS.map(({ kind, label }) => (
    <optgroup key={kind} label={label}>
      {PLACES.filter((place) => place.kind === kind).map((place) => (
        <option key={place.id} value={place.id} disabled={place.id === taken}>
          {place.name}
        </option>
      ))}
    </optgroup>
  ));

function ShareRoute({ title }: { title: string }) {
  const [isCopied, setIsCopied] = useState(false);
  const share = async () => {
    const url = location.href;
    try {
      if (navigator.share) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url);
      setIsCopied(true);
    } catch {
      // The person closed the share sheet.
    }
  };
  return (
    <button type="button" className="btn btn-quiet" onClick={() => void share()}>
      <span aria-live="polite">{isCopied ? "Link copied" : "Share"}</span>
    </button>
  );
}

interface PlannerProps {
  from: Start;
  to: Place;
  route: Route | null;
  whereabouts: Whereabouts;
  takesFocus: boolean;
  onChange: (from: string, to: string) => void;
  onShow: (at: Spot) => void;
  onStart: () => void;
  onClose: () => void;
}

export function Planner({ from, to, route, whereabouts, takesFocus, onChange, onShow, onStart, onClose }: PlannerProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takesFocus) heading.current?.focus({ preventScroll: true });
  }, [takesFocus]);
  const isFromMe = from === "me";
  const fromId = isFromMe ? "me" : from.id;
  const isOff = whereabouts.where.state === "off";
  const startFromMe = () => {
    onChange("me", to.id);
    whereabouts.start();
  };

  return (
    <section className="plan">
      <h1 ref={heading} tabIndex={-1}>
        Walk to {to.name}
      </h1>
      <div className="plan-ends">
        <label>
          <span>From</span>
          <select value={fromId} onChange={(event) => (event.target.value === "me" ? startFromMe() : onChange(event.target.value, to.id))}>
            <option value="me">My location</option>
            <PlaceOptions taken={to.id} />
          </select>
        </label>
        <label>
          <span>To</span>
          <select value={to.id} onChange={(event) => onChange(fromId, event.target.value)}>
            <PlaceOptions taken={isFromMe ? null : from.id} />
          </select>
        </label>
        <button type="button" className="plan-swap" aria-label="Swap start and end" disabled={isFromMe} onClick={() => onChange(to.id, fromId)}>
          <Icon name="swap" />
        </button>
      </div>
      {isFromMe && <WhereNote whereabouts={whereabouts} to={to} />}
      {isFromMe && isOff && (
        <div className="stack">
          <p>Share your location with this page to start from where you are. It stays on your phone.</p>
          <button type="button" className="btn" onClick={whereabouts.start}>
            Use my location
          </button>
        </div>
      )}
      {route && (
        <>
          <div className="plan-sum">
            <p role="status">
              <strong>{minutesFor(route.metres)} min</strong> {metresText(route.metres)}
            </p>
            <button type="button" className="btn" onClick={isFromMe ? onStart : startFromMe}>
              {isFromMe ? "Start walking" : "Use my location"}
            </button>
          </div>
          <StepList route={route} place={to.name} onShow={onShow} />
          {(route.lead > 0 || route.tail > 0) && (
            <p className="small muted">Dots mark open ground between the road and a building. The map does not know the paths there, so follow your eyes.</p>
          )}
        </>
      )}
      <div className="row">
        <ShareRoute title={`Walk to ${to.name}`} />
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          Close directions
        </button>
      </div>
    </section>
  );
}
