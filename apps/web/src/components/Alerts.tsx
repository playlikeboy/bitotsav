import { useEffect, useState } from "react";
import { useNow } from "../lib/fest.ts";
import { type AlertState, alertState, turnAlertsOff, turnAlertsOn } from "../lib/push.ts";
import { useAction } from "../lib/store.ts";
import { Failure } from "./parts.tsx";

export function Alerts() {
  const { data: now } = useNow();
  const [state, setState] = useState<AlertState>();
  useEffect(() => {
    void alertState().then(setState);
  }, []);
  const toggle = useAction(async () => setState(state === "on" ? await turnAlertsOff() : await turnAlertsOn(now?.pushKey ?? "")));

  if (!state) return null;
  if (state === "unsupported") return <p className="muted">This browser cannot show alerts. On an iPhone, add Bitotsav to your home screen first.</p>;
  if (state === "blocked") return <p className="muted">Alerts are blocked for this site. You can allow them in your browser settings.</p>;
  return (
    <div className="stack">
      <p>Get an alert when something urgent changes, such as a new venue or a delay. Nothing else is sent.</p>
      <div>
        <button type="button" className="btn btn-quiet btn-small" disabled={toggle.isBusy || !now} onClick={() => void toggle.run()}>
          {state === "on" ? "Turn alerts off" : "Turn alerts on"}
        </button>
      </div>
      <Failure error={toggle.error} />
    </div>
  );
}
