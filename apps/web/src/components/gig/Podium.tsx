import type { FestEvent } from "@bitotsav/shared";
import type { CSSProperties } from "react";
import { Walker } from "../../art/Walker.tsx";

const PLACES = ["First", "Second", "Third"] as const;

/** Three risers. The height of each is its share of the points. */
export function Podium({ event, points }: { event: FestEvent; points: NonNullable<FestEvent["points"]> }) {
  const most = Math.max(...points);
  return (
    <section className="podium-part">
      <h2>Points for the squad</h2>
      <ol className="podium">
        {PLACES.map((place, index) => (
          <li key={place} style={{ "--share": (points[index] ?? 0) / most } as CSSProperties}>
            {index === 0 && <Walker seed={`${event.id}-winner`} species="elephant" />}
            <p>
              <strong>{points[index]}</strong>
              <span>{place}</span>
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
