import type { FestSettings } from "@bitotsav/shared";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { Bloom } from "../art/Bloom.tsx";
import { daysToGo, festDates, isOver, useNow } from "../lib/fest.ts";
import "../styles/landing.css";

/** Where each flower stands in percent, and its size. Together they are the forest on fire. */
const FOREST = [
  [-6, 0.9],
  [9, 0.62],
  [20, 1.05],
  [36, 0.72],
  [47, 1.2],
  [65, 0.68],
  [75, 1],
  [90, 0.8],
] as const;

interface Words {
  heading: string;
  body: string;
}

function wordsFor(settings: Pick<FestSettings, "startDate" | "days"> | undefined): Words {
  const dates = settings && festDates(settings);
  if (!settings || !dates) {
    return { heading: "Be the first to know", body: "The 2027 dates are not out yet. Turn on alerts, and your phone tells you as soon as we announce them." };
  }
  if (isOver(settings)) return { heading: "Until the next one", body: "Turn on alerts, and your phone tells you as soon as the next dates are out." };
  const left = daysToGo(settings.startDate);
  return {
    heading: left ? `${left} ${left === 1 ? "day" : "days"} to go` : "See you there",
    body: `Bitotsav is on ${dates}. Turn on alerts, and your phone tells you before each event starts.`,
  };
}

/** The last thing before the credits: how not to miss it. */
export function HearFirst() {
  const { data: now } = useNow();
  const { heading, body } = wordsFor(now?.settings);
  return (
    <section className="last on-palash">
      <div className="band-in last-words">
        <h2>{heading}</h2>
        <p className="large">{body}</p>
        <div className="row">
          <Link to="/alerts" className="btn">
            Turn on alerts
          </Link>
        </div>
      </div>
      <div className="last-forest" aria-hidden="true">
        {FOREST.map(([at, size], index) => (
          <span key={at} style={{ "--at": at, "--size": size, "--turn": index } as CSSProperties}>
            <Bloom stage="blaze" isCombed />
          </span>
        ))}
      </div>
    </section>
  );
}
