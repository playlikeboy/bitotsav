import { type KeyboardEvent, useEffect, useRef } from "react";
import { Link } from "react-router";
import { GamePanel } from "../components/Board.tsx";
import { DholField, dholCall } from "../components/DholField.tsx";
import { BattleNews } from "../components/Drummers.tsx";
import { useTitle } from "../components/parts.tsx";
import { useCountdown, useDhol } from "../lib/dhol.ts";
import { feel } from "../lib/feel.ts";
import { useMe } from "../lib/fest.ts";
import { wakeSound } from "../lib/sound.ts";
import { refreshUnder } from "../lib/store.ts";

/** The scores are written just after the battle ends. */
const SCORES_WRITTEN_MS = 1500;
/** Made once, so the rope can redraw five times a second without redrawing the board. */
const BOARD = (
  <div className="page">
    <GamePanel game="dhol" />
  </div>
);

export default function DholPage() {
  useTitle("Dhol battle | Bitotsav");
  const { data: me } = useMe();
  const { state, side, top, result, isOpen, skew, tap } = useDhol(me === undefined ? "off" : me ? "play" : "watch");
  const left = useCountdown(state, skew);
  const beats = useRef(0);
  const isPlaying = state?.phase === "play";
  const hasScored = result !== undefined && result.points > 0;
  useEffect(() => {
    if (!hasScored) return undefined;
    const timer = setTimeout(() => void refreshUnder("/play/boards/dhol"), SCORES_WRITTEN_MS);
    return () => clearTimeout(timer);
  }, [hasScored]);

  useEffect(() => {
    if (hasScored) feel("cheer");
  }, [hasScored]);

  const hit = () => {
    if (!isPlaying) return;
    tap();
    feel(beats.current++ % 4 === 0 ? "deep" : "sharp");
  };
  const onKey = (event: KeyboardEvent) => {
    if ((event.key === " " || event.key === "Enter") && !event.repeat) {
      event.preventDefault();
      hit();
    }
  };

  const news = <BattleNews state={state} top={top} result={result} />;

  return (
    <>
      <h1 className="sr-only">Dhol battle</h1>
      <DholField state={state} side={side} top={top}>
        <p className="dhol-call" role="status">
          {me && !isOpen && state ? "Lost the signal. Reconnecting…" : dholCall(state, left)}
        </p>
        {me === null ? (
          <>
            {news}
            <Link to="/login?next=/play/dhol" className="btn">
              Sign in to drum
            </Link>
          </>
        ) : (
          <div className="drum-spot">
            {/* An iPhone lets a page be heard when the finger lifts, not when it lands. */}
            <button type="button" className="drum" data-quiet disabled={!isPlaying} onPointerDown={hit} onPointerUp={wakeSound} onKeyDown={onKey}>
              {isPlaying ? "Drum" : "Wait"}
            </button>
            {news}
          </div>
        )}
      </DholField>
      {BOARD}
    </>
  );
}
