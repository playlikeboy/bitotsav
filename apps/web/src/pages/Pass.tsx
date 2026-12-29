import { formatId, type PassView } from "@bitotsav/shared";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Walker } from "../art/Walker.tsx";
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
  isListed: boolean;
  seed: string;
}

/** Shows a check-in, or a new place on the list, soon after it happens. */
const UPDATE_MS = 20_000;

function useDevice() {
  const [device, setDevice] = useState<Device>();
  const [hasFailed, setHasFailed] = useState(false);
  useEffect(() => {
    getDevice().then(setDevice, () => setHasFailed(true));
  }, []);
  return { device, hasFailed };
}

const NoPassNeeded = () => (
  <p>
    <strong>Day events need no pass.</strong> Walk in with your college ID. <Link to="/events">See what is on</Link>
  </p>
);

function FirstPass({ seed, onMake }: { seed: string; onMake: () => Promise<unknown> }) {
  const { data: now } = useNow();
  const { data: me } = useMe();
  const make = useAction(onMake);
  if (now && !now.settings.passesOpen) {
    return (
      <div className="stack">
        <Notice>You are on the night pass list. Passes are not open yet, so check back closer to the fest.</Notice>
        <NoPassNeeded />
      </div>
    );
  }
  return (
    <div className="first-pass on-palash">
      <Walker seed={seed} stamps={0} label="yours, and it goes on your pass" />
      <div className="stack">
        <h2>You are on the list</h2>
        <p>
          Make your pass on the phone you will carry. It opens the night arena, and your animal from <Link to="/wall">the wall</Link> goes on it.
        </p>
        <p>
          It will say <strong>{me?.name}</strong>. Check that against your college ID now, because after this only the help desk can change it.{" "}
          <Link to="/me?next=/pass">Fix my name</Link>
        </p>
        <button type="button" className="btn" disabled={make.isBusy} aria-busy={make.isBusy} onClick={() => void make.run()}>
          {make.isBusy ? "Making your pass…" : "Make my night pass"}
        </button>
        <Failure error={make.error} />
      </div>
    </div>
  );
}

/** Most people land here, so it says what they can do before it says what they cannot. */
function NotListed({ seed }: { seed: string }) {
  const { data: me } = useMe();
  const { data: now } = useNow();
  const help = now?.settings.helpEmail;
  return (
    <div className="first-pass on-palash">
      <Walker seed={seed} stamps={0} label="yours, on the wall with everyone else’s" />
      <div className="stack">
        <h2>You do not need a pass for the day</h2>
        <p>Every day event is open. Bring your college ID and walk in.</p>
        <div className="row">
          <Link to="/events" className="btn">
            See the events
          </Link>
        </div>
        <h3>And the night shows?</h3>
        <p>
          The arena is for students living in the main-campus hostels, and for people the fest team has added. <strong>{me?.email}</strong> is not on that list.
        </p>
        <p>
          {me?.isBit
            ? "If you live in a hostel here, ask the fest team to add this address. This page changes by itself when they do."
            : "BIT student? Sign in with your bitmesra.ac.in address, because that is the one on the hostel list."}
          {help && (
            <>
              {" "}
              <a href={`mailto:${help}`}>Email the help desk</a>
            </>
          )}
        </p>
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
          <p>Night pass</p>
        </div>
        <Walker seed={seed} stamps={stamps} label="the animal on your pass" />
      </div>
      {pass.cert ? (
        <LiveQr cert={pass.cert} device={device} />
      ) : (
        <div className="stack">
          <p>Your pass is on another phone. Moving it here stops the old one from working.</p>
          <button type="button" className="btn" disabled={move.isBusy} aria-busy={move.isBusy} onClick={() => void move.run()}>
            Move my pass to this phone
          </button>
          <Failure error={move.error} />
        </div>
      )}
      <div>
        <p>If your phone dies, tell the gate</p>
        <p className="ticket-code">{formatId(pass.id)}</p>
      </div>
      {pass.inside.length > 0 && <p>You are checked in at the night arena.</p>}
      {pass.hasBand && <p>A wristband is linked to this pass.</p>}
    </section>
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
  const { pass, isListed, seed } = data;
  if (!pass) return isListed ? <FirstPass seed={seed} onMake={() => send("/pass")} /> : <NotListed seed={seed} />;
  if (pass.status === "revoked") {
    return (
      <div className="stack">
        <Notice tone="bad">This pass was cancelled. If you think that is a mistake, take your college ID to the help desk.</Notice>
        <NoPassNeeded />
      </div>
    );
  }
  return (
    <div className="pass-layout">
      <Ticket pass={pass} seed={seed} stamps={Object.keys(trail?.collected ?? {}).length} device={device} onMove={() => send("/pass/device")} />
      <div className="stack-l">
        <section className="stack">
          <h2>At the arena gate</h2>
          <p>Hold the code up to the volunteer’s phone. It works with no signal and changes by itself, so a screenshot will not work.</p>
          <NoPassNeeded />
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
      <Page title="Night pass">
        <YourPass />
      </Page>
    </SignedIn>
  );
}
