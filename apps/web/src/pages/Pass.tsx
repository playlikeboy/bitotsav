import { formatId, type PassView, ZONE_LABELS } from "@bitotsav/shared";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Creature } from "../art/Creature.tsx";
import { Alerts } from "../components/Alerts.tsx";
import { LiveQr } from "../components/LiveQr.tsx";
import { Failure, Loading, Notice, Page, SignedIn } from "../components/parts.tsx";
import { api } from "../lib/api.ts";
import { type Device, getDevice } from "../lib/device.ts";
import { useMe, useNow } from "../lib/fest.ts";
import { refresh, useAction, useApi, useRefreshEvery } from "../lib/store.ts";
import "../styles/pass.css";

interface PassReply {
  pass: PassView | null;
  seed: string;
}

/** Shows a check-in, a night pass or a waitlist place soon after it changes. */
const UPDATE_MS = 20_000;
const TIER_LABELS = { day: "Day pass", night: "Day and night pass" } as const;

function useDevice() {
  const [device, setDevice] = useState<Device>();
  const [hasFailed, setHasFailed] = useState(false);
  useEffect(() => {
    getDevice().then(setDevice, () => setHasFailed(true));
  }, []);
  return { device, hasFailed };
}

function FirstPass({ seed, onMake }: { seed: string; onMake: () => Promise<unknown> }) {
  const { data: now } = useNow();
  const { data: me } = useMe();
  const make = useAction(onMake);
  if (now && !now.settings.passesOpen) return <Notice>Passes are not open right now. Check back closer to the fest.</Notice>;
  return (
    <div className="first-pass on-palash">
      <Creature seed={seed} stamps={0} label="yours once you have a pass" />
      <div className="stack">
        <h2>This one is yours</h2>
        <p>Your pass comes with an animal nobody else has. Collect stamps around campus and it fills with pattern.</p>
        <p>
          It will say <strong>{me?.name}</strong>. Check that against your college ID now, because after this only the help desk can change it.{" "}
          <Link to="/me?next=/pass">Fix my name</Link>
        </p>
        <button type="button" className="btn" disabled={make.isBusy} onClick={() => void make.run()}>
          {make.isBusy ? "Making your pass…" : "Make my pass"}
        </button>
        <Failure error={make.error} />
      </div>
    </div>
  );
}

interface TicketProps {
  pass: PassView;
  seed: string;
  stamps: number;
  device: Device;
  onMove: () => Promise<unknown>;
}

function Ticket({ pass, seed, stamps, device, onMove }: TicketProps) {
  const { data: me } = useMe();
  const move = useAction(onMove);
  return (
    <section className="ticket on-palash" aria-label="Your pass">
      <div className="ticket-top">
        <div>
          <h2>{me?.name}</h2>
          <p>{TIER_LABELS[pass.tier]}</p>
        </div>
        <Creature seed={seed} stamps={stamps} label="the animal on your pass" />
      </div>
      {pass.cert ? (
        <LiveQr cert={pass.cert} device={device} />
      ) : (
        <div className="stack">
          <p>Your pass is on another phone. Moving it here stops the old one from working.</p>
          <button type="button" className="btn" disabled={move.isBusy} onClick={() => void move.run()}>
            Move my pass to this phone
          </button>
          <Failure error={move.error} />
        </div>
      )}
      <div>
        <p>If your phone dies, tell the gate</p>
        <p className="ticket-code">{formatId(pass.id)}</p>
      </div>
      {pass.inside.length > 0 && <p>You are checked in: {pass.inside.map((zone) => ZONE_LABELS[zone].toLowerCase()).join(", ")}.</p>}
      {pass.hasBand && <p>A wristband is linked to this pass.</p>}
    </section>
  );
}

function NightPass({ pass, reload }: { pass: PassView; reload: () => void }) {
  const { data: me } = useMe();
  const ask = useAction(async () => {
    await api("/pass/night", { method: "POST" });
    reload();
  });
  if (pass.tier === "night") return <p>Your pass opens the main gate and the night arena.</p>;
  if (!me?.isBit) return <p>Your pass opens the main gate for the day events. Night shows are for students living on the main campus.</p>;
  if (pass.nightRequested) return <p>You asked for a night pass. An organiser will check the hostel list. This page updates by itself.</p>;
  return (
    <div className="stack">
      <p>Your pass opens the main gate. If you live in a main-campus hostel, ask for the night shows too.</p>
      <div>
        <button type="button" className="btn btn-quiet btn-small" disabled={ask.isBusy} onClick={() => void ask.run()}>
          I live on campus
        </button>
      </div>
      <Failure error={ask.error} />
    </div>
  );
}

function YourPass() {
  const { device, hasFailed } = useDevice();
  const path = device ? `/pass?device=${device.key}` : null;
  const { data, error, reload } = useApi<PassReply>(path);
  useRefreshEvery(path, UPDATE_MS);
  const { data: trail } = useApi<{ collected: Record<string, number> }>("/play/stamps");

  if (hasFailed) {
    return <Notice tone="bad">This browser cannot keep a pass, often because it is in private mode. Open the page in a normal Chrome or Safari window.</Notice>;
  }
  if (!device || !data) return error ? <Failure error={error} onRetry={reload} /> : <Loading what="Opening your pass" />;

  const send = async (to: "/pass" | "/pass/device") => {
    await api(to, { method: "POST", body: { deviceKey: device.key } });
    if (path) await refresh(path);
    if (to === "/pass") await refresh("/auth/me");
  };
  const { pass, seed } = data;
  if (!pass) return <FirstPass seed={seed} onMake={() => send("/pass")} />;
  if (pass.status === "revoked") return <Notice tone="bad">This pass was cancelled. If you think that is a mistake, take your college ID to the help desk.</Notice>;
  if (pass.status === "waitlist") {
    return (
      <div className="stack">
        <Notice tone="haldi">You are on the waitlist. All visitor passes are taken for now. If one frees up it will appear here.</Notice>
        <p>Please do not travel to Mesra without a pass. The gate cannot let you in.</p>
        <Alerts />
      </div>
    );
  }
  return (
    <div className="pass-layout">
      <Ticket pass={pass} seed={seed} stamps={Object.keys(trail?.collected ?? {}).length} device={device} onMove={() => send("/pass/device")} />
      <div className="stack-l">
        <section className="stack">
          <h2>At the gate</h2>
          <p>Hold the code up to the volunteer’s phone. It works with no signal and changes by itself, so a screenshot will not work.</p>
          <NightPass pass={pass} reload={reload} />
        </section>
        <section className="stack">
          <h2>Alerts</h2>
          <Alerts />
        </section>
        <section className="stack">
          <h2>Your animal</h2>
          <p>
            It is already on <Link to="/wall">the wall</Link>. Find the codes on the <Link to="/play/stamps">stamp trail</Link> to finish its pattern.
          </p>
        </section>
      </div>
    </div>
  );
}

export default function PassPage() {
  return (
    <SignedIn needsProfile>
      <Page title="Your pass">
        <YourPass />
      </Page>
    </SignedIn>
  );
}
