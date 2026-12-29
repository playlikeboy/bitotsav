import { findPlace } from "@bitotsav/shared";
import { Link } from "react-router";
import { Creature } from "../art/Creature.tsx";
import { GamePanel } from "../components/Board.tsx";
import { Failure, Loading, Page, SignedIn } from "../components/parts.tsx";
import { ago } from "../lib/fest.ts";
import { useApi } from "../lib/store.ts";
import "../styles/play.css";

interface Trail {
  places: string[];
  collected: Record<string, number>;
}

function TrailBody() {
  const { data, error, reload } = useApi<Trail>("/play/stamps");
  const { data: pass } = useApi<{ seed: string }>("/pass");
  if (!data) return error ? <Failure error={error} onRetry={reload} /> : <Loading />;
  const count = Object.keys(data.collected).length;
  return (
    <div className="stack-l">
      {pass && (
        <div className="trail-animal">
          <Creature seed={pass.seed} stamps={count} label={`yours, with ${count} of ${data.places.length} stamps`} />
        </div>
      )}
      <p className="large">{count === data.places.length ? "You found them all. Your animal is finished." : `${count} of ${data.places.length} found.`}</p>
      <ul className="trail">
        {data.places.map((id) => {
          const at = data.collected[id];
          return (
            <li key={id} className={`stamp ${at ? "stamp-got on-haldi" : ""}`}>
              <Link to={`/map?place=${id}`}>{findPlace(id)?.name ?? id}</Link>
              <span className="small">{at ? `Found ${ago(at)}` : "Not found yet"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function Stamps() {
  return (
    <SignedIn>
      <Page title="Stamp trail" lede="A printed code is up at each of these places. Point your phone’s camera at it and open the link.">
        <div className="stack-l">
          <TrailBody />
          <GamePanel game="stamps" />
        </div>
      </Page>
    </SignedIn>
  );
}
