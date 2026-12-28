import { type ScanResult, type Tier, ZONE_LABELS, ZONES, type Zone } from "@bitotsav/shared";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { BandLink } from "../components/BandLink.tsx";
import { Choices, Failure, SignedIn, useTitle } from "../components/parts.tsx";
import { type ApiFailure, toFailure } from "../lib/api.ts";
import { ago, useMe } from "../lib/fest.ts";
import { downloadBundle, type GateOutcome, type GateScan, queueLength, readInput, savedBundle, scanPass, sendQueue } from "../lib/gate.ts";
import { connect } from "../lib/live.ts";
import { startScanner } from "../lib/scanner.ts";
import { playAdmit, playRefuse, wakeSound } from "../lib/sound.ts";
import { useApi } from "../lib/store.ts";
import "../styles/crew.css";

const BUNDLE_EVERY_MS = 3 * 60_000;
const QUEUE_EVERY_MS = 10_000;
const SAME_CODE_MS = 6000;
const ADMIT_SHOWS_MS = 1800;
/** The start of a code names the pass. The rest changes every 15 seconds. */
const SAME_PASS_LENGTH = 100;

const VERDICTS: Record<ScanResult, { title: string; detail: string }> = {
  admit: { title: "Let them in", detail: "" },
  exit: { title: "Out", detail: "" },
  already_inside: { title: "Already inside", detail: "This pass was scanned in and not out. Check their college ID against the name." },
  not_inside: { title: "Was not inside", detail: "This pass was never scanned in here." },
  wrong_tier: { title: "Day pass only", detail: "This pass does not open the night arena." },
  waitlist: { title: "On the waitlist", detail: "They do not have a pass yet." },
  revoked: { title: "Pass cancelled", detail: "Send them to the help desk." },
  unknown: { title: "No such pass", detail: "Check the code and try again." },
  forged: { title: "Fake pass", detail: "This code was not made by us. Call your shift lead." },
  expired: { title: "Expired", detail: "Ask them to open their pass with a signal once." },
  stale: { title: "Old code", detail: "This is a screenshot, or their phone was asleep. Ask them to open the pass page." },
  replaced: { title: "Pass has moved", detail: "This pass now lives on another phone, or was changed. Ask them to open the pass page with a signal." },
  unreadable: { title: "Not a pass", detail: "Ask them to open the pass page." },
};
const TIERS: Record<Tier, string> = { day: "Day pass", night: "Day and night pass" };

function Verdict({ outcome, onClose }: { outcome: GateOutcome; onClose: () => void }) {
  const { title, detail } = VERDICTS[outcome.result];
  const isGood = outcome.result === "admit" || outcome.result === "exit";
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    if (!isGood || outcome.warning) return undefined;
    const timer = setTimeout(onClose, ADMIT_SHOWS_MS);
    return () => clearTimeout(timer);
  }, [isGood, outcome, onClose]);
  return (
    <button ref={close} type="button" className={`gate-result ${isGood ? `gate-${outcome.result}` : ""}`} onClick={onClose} aria-live="assertive">
      <strong>{title}</strong>
      {outcome.name && <span>{outcome.name}</span>}
      {(outcome.tier || outcome.college) && <span>{[outcome.tier && TIERS[outcome.tier], outcome.college].filter(Boolean).join(", ")}</span>}
      {detail && <span>{detail}</span>}
      {outcome.result === "already_inside" && outcome.lastAt && <span>Last scanned {ago(outcome.lastAt)}.</span>}
      {outcome.warning && <span className="gate-warn">{outcome.warning}</span>}
      <span>Tap to scan the next one</span>
    </button>
  );
}

/** Keeps the offline lists fresh and pushes out scans that were made without a signal. */
function useGateSync() {
  const [waiting, setWaiting] = useState(0);
  const [bundleAt, setBundleAt] = useState<number>();
  const count = useCallback(async () => setWaiting(await queueLength()), []);
  useEffect(() => {
    const fetchBundle = () =>
      downloadBundle()
        .catch(() => savedBundle())
        .then((bundle) => setBundleAt(bundle?.serverTime));
    const flush = () => sendQueue().then(setWaiting, count);
    const onOnline = () => {
      void fetchBundle();
      void flush();
    };
    onOnline();
    const timers = [setInterval(fetchBundle, BUNDLE_EVERY_MS), setInterval(flush, QUEUE_EVERY_MS)];
    addEventListener("online", onOnline);
    return () => {
      timers.forEach(clearInterval);
      removeEventListener("online", onOnline);
    };
  }, [count]);
  return { waiting, bundleAt, count };
}

function useInside() {
  const { data } = useApi<{ inside: Record<Zone, number>; arenaCapacity: number }>("/crew/stats");
  const [live, setLive] = useState<Partial<Record<Zone, number>>>({});
  useEffect(() => {
    const socket = connect("/crew/live", {
      onMessage: (raw) => {
        const message = raw as { type: string; zone: Zone; inside: number };
        if (message.type === "crowd") setLive((now) => ({ ...now, [message.zone]: message.inside }));
      },
    });
    return socket.close;
  }, []);
  return (zone: Zone) => live[zone] ?? data?.inside[zone];
}

function Camera({ onText }: { onText: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"off" | "on" | "blocked">("off");
  const handler = useRef(onText);
  const stop = useRef<() => void>(undefined);
  useEffect(() => {
    handler.current = onText;
  });
  useEffect(() => () => stop.current?.(), []);
  const start = async () => {
    wakeSound();
    if (!video.current) return;
    try {
      stop.current = await startScanner(video.current, (text) => handler.current(text));
      setState("on");
    } catch {
      setState("blocked");
    }
  };
  return (
    <div className="gate-view">
      <video ref={video} muted playsInline />
      {state === "on" ? (
        <div className="gate-frame" />
      ) : (
        <div className="gate-start">
          <p>
            {state === "blocked"
              ? "The camera is blocked. Allow it in the browser settings, or type codes below."
              : "Point the camera at the code on their phone or wristband."}
          </p>
          <button type="button" className="btn" onClick={() => void start()}>
            Start the camera
          </button>
        </div>
      )}
    </div>
  );
}

function Gate() {
  const [zone, setZone] = useState<Zone>("campus");
  const [direction, setDirection] = useState<GateScan["direction"]>("in");
  const [typed, setTyped] = useState("");
  const [outcome, setOutcome] = useState<GateOutcome>();
  const [error, setError] = useState<ApiFailure>();
  const [isLinking, setIsLinking] = useState(false);
  const isBusy = useRef(false);
  const last = useRef({ text: "", at: 0 });
  const { waiting, bundleAt, count } = useGateSync();
  const inside = useInside();

  const check = async (text: string) => {
    if (isBusy.current) return;
    isBusy.current = true;
    setError(undefined);
    try {
      const input = readInput(text) ?? { method: "qr" as const, payload: text.slice(0, 700) };
      const result = await scanPass({ zone, direction, ...input });
      setOutcome(result);
      const isGood = result.result === "admit" || result.result === "exit";
      (isGood ? playAdmit : playRefuse)();
      navigator.vibrate?.(isGood ? 60 : [120, 80, 120]);
      await count();
    } catch (caught) {
      setError(toFailure(caught));
    } finally {
      isBusy.current = false;
    }
  };
  /** A phone held up to the camera is seen many times a second, so the same code is read once. */
  const onCamera = (text: string) => {
    if (outcome || isLinking || isBusy.current) return;
    const start = text.slice(0, SAME_PASS_LENGTH);
    const isRepeat = start === last.current.text && Date.now() - last.current.at < SAME_CODE_MS;
    last.current = { text: start, at: Date.now() };
    if (!isRepeat) void check(text);
  };
  const onType = (event: FormEvent) => {
    event.preventDefault();
    if (!typed.trim()) return;
    void check(typed);
    setTyped("");
  };
  const close = useCallback(() => {
    last.current = { ...last.current, at: Date.now() };
    setOutcome(undefined);
  }, []);

  return (
    <div className="gate on-deep">
      <header className="gate-top">
        <div className="spread">
          <h1 className="large">Gate</h1>
          <Link to="/">Leave</Link>
        </div>
        <Choices label="Where" options={ZONES.map((id) => ({ value: id, label: ZONE_LABELS[id] }))} value={zone} onChange={setZone} />
        <Choices
          label="Direction"
          options={[
            { value: "in", label: "Coming in" },
            { value: "out", label: "Going out" },
          ]}
          value={direction}
          onChange={setDirection}
        />
      </header>
      <Camera onText={onCamera} />
      <footer className="gate-bottom">
        <form className="gate-entry" onSubmit={onType}>
          <input
            className="input"
            aria-label="Pass code"
            placeholder="Type the 8-character code"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <button type="submit" className="btn btn-quiet">
            Check
          </button>
        </form>
        <Failure error={error} />
        <div className="spread">
          <p>{inside(zone) === undefined ? "Counting…" : `${inside(zone)} inside`}</p>
          <button type="button" className="link" onClick={() => setIsLinking(true)}>
            Link a wristband
          </button>
        </div>
        <p className="small" role="status">
          {waiting > 0 && `${waiting} ${waiting === 1 ? "scan is" : "scans are"} waiting for a signal. `}
          {bundleAt ? `Works with no signal. List updated ${ago(bundleAt)}.` : "Not ready for no-signal scanning yet."}
        </p>
      </footer>
      {outcome && <Verdict outcome={outcome} onClose={close} />}
      {isLinking && <BandLink onClose={() => setIsLinking(false)} />}
    </div>
  );
}

function CrewOnly() {
  const { data: me } = useMe();
  if (me?.role === "attendee") {
    return (
      <div className="page page-narrow stack">
        <h1>Crew only</h1>
        <p>Your account cannot scan passes. An admin can add you to the crew.</p>
        <Link to="/">Go to the home page</Link>
      </div>
    );
  }
  return <Gate />;
}

export default function Crew() {
  useTitle("Gate | Bitotsav");
  return (
    <SignedIn>
      <CrewOnly />
    </SignedIn>
  );
}
