import type { StartChoice } from "@bitotsav/shared";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useStartChoice } from "../lib/alerts.ts";
import { useMe, useNow } from "../lib/fest.ts";
import { type AlertState, alertState, syncAlerts, turnAlertsOff, turnAlertsOn } from "../lib/push.ts";
import { useAction } from "../lib/store.ts";
import { Choices, Failure } from "./parts.tsx";

const EVENTS: readonly { value: StartChoice; label: string }[] = [
  { value: "all", label: "Every event" },
  { value: "mine", label: "Events I entered" },
  { value: "none", label: "No events" },
];

const PROBLEMS: Partial<Record<AlertState, string>> = {
  unsupported: "This browser can only show alerts while Bitotsav is open. On an iPhone, add Bitotsav to your home screen first.",
  blocked: "Alerts are blocked for this site, so they only show while Bitotsav is open. You can allow them in your browser settings.",
};

function StartPicker() {
  const { data: me } = useMe();
  const [choice, setChoice] = useStartChoice();
  const pick = useAction(async (next: StartChoice) => {
    setChoice(next);
    await syncAlerts(me?.id ?? null, next);
  });
  return (
    <div className="stack">
      <p>Tell me when these are about to start:</p>
      <Choices label="Event starts" options={EVENTS} value={choice} onChange={(next) => void pick.run(next)} />
      {choice === "mine" && !me && (
        <p className="muted">
          <Link to="/login?next=/alerts">Sign in</Link> so we know which events you entered.
        </p>
      )}
      <Failure error={pick.error} />
    </div>
  );
}

/** Turns alerts on for this phone, and picks which event starts it hears about. */
export function Alerts() {
  const { data: now } = useNow();
  const { data: me } = useMe();
  const [choice] = useStartChoice();
  const [state, setState] = useState<AlertState>();
  useEffect(() => {
    void alertState().then(setState);
  }, []);
  const toggle = useAction(async () => setState(state === "on" ? await turnAlertsOff() : await turnAlertsOn(now?.pushKey ?? "", me?.id ?? null, choice)));

  if (!state) return null;
  const problem = PROBLEMS[state];
  return (
    <div className="stack">
      {problem ? (
        <p className="muted">{problem}</p>
      ) : (
        <>
          <p>News from the organisers, and a reminder before events start. They reach this phone even when Bitotsav is closed.</p>
          <div>
            <button
              type="button"
              className={`btn ${state === "on" ? "btn-quiet btn-small" : ""}`}
              disabled={toggle.isBusy || !now}
              aria-busy={toggle.isBusy}
              onClick={() => void toggle.run()}
            >
              {state === "on" ? "Turn alerts off" : "Turn alerts on"}
            </button>
          </div>
          <Failure error={toggle.error} />
        </>
      )}
      <StartPicker />
    </div>
  );
}
