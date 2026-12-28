import { type KeyboardEvent, useRef } from "react";
import { Link } from "react-router";
import { DholField, dholCall } from "../components/DholField.tsx";
import { useTitle } from "../components/parts.tsx";
import { useCountdown, useDhol } from "../lib/dhol.ts";
import { useMe } from "../lib/fest.ts";
import { playDhol } from "../lib/sound.ts";

export default function DholPage() {
  useTitle("Dhol battle | Bitotsav");
  const { data: me } = useMe();
  const { state, side, isOpen, skew, tap } = useDhol(me === undefined ? "off" : me ? "play" : "watch");
  const left = useCountdown(state, skew);
  const beats = useRef(0);
  const isPlaying = state?.phase === "play";

  const hit = () => {
    if (!isPlaying) return;
    tap();
    playDhol(beats.current++ % 4 === 0);
    navigator.vibrate?.(8);
  };
  const onKey = (event: KeyboardEvent) => {
    if ((event.key === " " || event.key === "Enter") && !event.repeat) {
      event.preventDefault();
      hit();
    }
  };

  return (
    <>
      <h1 className="sr-only">Dhol battle</h1>
      <DholField state={state} side={side}>
        <p className="dhol-call" role="status">
          {me && !isOpen && state ? "Lost the signal. Reconnecting…" : dholCall(state, left)}
        </p>
        {me === null ? (
          <Link to="/login?next=/play/dhol" className="btn">
            Sign in to drum
          </Link>
        ) : (
          <button type="button" className="drum" disabled={!isPlaying} onPointerDown={hit} onKeyDown={onKey}>
            {isPlaying ? "Drum" : "Wait"}
          </button>
        )}
      </DholField>
    </>
  );
}
