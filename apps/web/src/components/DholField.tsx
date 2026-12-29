import type { DholSide, DholState, DholTop } from "@bitotsav/shared";
import type { CSSProperties, ReactNode } from "react";
import { Walker } from "../art/Walker.tsx";
import { Drummers } from "./Drummers.tsx";
import "../styles/play.css";

const NAMES: Record<DholSide, string> = { haldi: "Haldi", geru: "Geru" };
export const sideName = (side: DholSide): string => NAMES[side];

export function dholCall(state: DholState | undefined, left: number): string {
  if (!state) return "Finding the battle…";
  if (state.phase === "waiting") return "Waiting for one more drummer. Send a friend the link.";
  if (state.phase === "lobby") return `Next battle in ${left}`;
  if (state.phase === "play") return `Drum! ${left} seconds`;
  return state.winner === "draw" || !state.winner ? "A dead heat" : `${NAMES[state.winner]} wins`;
}

interface DholFieldProps {
  state: DholState | undefined;
  side?: DholSide | undefined;
  top?: DholTop["top"] | undefined;
  children: ReactNode;
}

/** The whole screen is the rope: whoever drums faster floods it with their colour. */
export function DholField({ state, side, top, children }: DholFieldProps) {
  const team = (name: DholSide) => (
    <div>
      <h2>{NAMES[name]}</h2>
      <p>
        {state?.players[name] ?? 0} drumming{side === name && ", you too"}
      </p>
      <Drummers rows={top?.[name] ?? []} side={NAMES[name]} />
    </div>
  );
  // Between battles they only shuffle their feet, so nothing keeps moving while you wait.
  const isPulling = state?.phase === "play";
  return (
    <div className="dhol" style={{ "--rope": state?.rope ?? 0 } as CSSProperties}>
      <div className="dhol-sides">
        {team("haldi")}
        {team("geru")}
      </div>
      <div className="dhol-middle">{children}</div>
      <div className="dhol-pull" aria-hidden="true">
        <Walker seed="haldi-side" species="elephant" isEndless={isPulling} pace={1.6} />
        <Walker seed="geru-team" species="bull" isEndless={isPulling} pace={1.7} />
      </div>
    </div>
  );
}
