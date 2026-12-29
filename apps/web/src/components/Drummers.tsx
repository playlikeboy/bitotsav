import { DHOL_SIDES, type DholResult, type DholState, type DholTop, type Drummer } from "@bitotsav/shared";
import { ordinal } from "../lib/boards.ts";
import "../styles/boards.css";

/**
 * The fastest hands on one side. Each name has a plate of its own, as the other colour can flood
 * over it. The room for them is there from the start, so nothing moves once people are drumming.
 */
export const Drummers = ({ rows, side }: { rows: readonly Drummer[]; side: string }) =>
  rows.length ? (
    <ol className="drummers" aria-label={`Fastest for ${side}`}>
      {rows.map((drummer, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: drummers carry no id on purpose
        <li key={index}>
          <span className="board-who">
            <bdi className="board-name">{drummer.name}</bdi>
            {drummer.detail && <bdi className="board-detail">{drummer.detail}</bdi>}
          </span>
          <strong>{drummer.taps}</strong>
        </li>
      ))}
    </ol>
  ) : (
    <div className="drummers" />
  );

const taps = (count: number) => `${count} ${count === 1 ? "tap" : "taps"}`;

interface BattleNewsProps {
  state: DholState | undefined;
  top: DholTop["top"] | undefined;
  result?: DholResult | undefined;
}

/** After a battle: who had the fastest hands, and how you did. */
export function BattleNews({ state, top, result }: BattleNewsProps) {
  if (state?.phase !== "result" || !top) return null;
  const [fastest] = DHOL_SIDES.flatMap((side) => top[side]).toSorted((a, b) => b.taps - a.taps);
  if (!fastest) return null;
  return (
    <div className="battle-news">
      <p>
        Fastest hands:{" "}
        <strong>
          <bdi>{fastest.name}</bdi>
        </strong>
        , {taps(fastest.taps)}
      </p>
      {result && (
        <p>
          You: {taps(result.taps)}, {ordinal(result.place)} of {result.drummers}
          {result.points > 0 && `, +${result.points} ${result.points === 1 ? "point" : "points"}`}
        </p>
      )}
    </div>
  );
}
