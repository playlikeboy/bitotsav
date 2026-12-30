import { findPlace } from "@bitotsav/shared";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { Walker } from "../art/Walker.tsx";
import { Failure, Loading, Page, SignedIn } from "../components/parts.tsx";
import { type ApiFailure, api, toFailure } from "../lib/api.ts";
import { feel } from "../lib/feel.ts";
import { refresh, useApi } from "../lib/store.ts";
import "../styles/play.css";

interface Claimed {
  placeId: string;
  isNew: boolean;
}

function Claim({ code }: { code: string }) {
  const [claimed, setClaimed] = useState<Claimed>();
  const [error, setError] = useState<ApiFailure>();
  const { data: trail } = useApi<{ collected: Record<string, number> }>("/play/stamps");
  const { data: pass } = useApi<{ seed: string }>("/pass");
  const hasAsked = useRef(false);
  useEffect(() => {
    if (hasAsked.current) return;
    hasAsked.current = true;
    api<Claimed>("/play/stamps", { method: "POST", body: { code } })
      .then((reply) => {
        setClaimed(reply);
        if (reply.isNew) feel("stamp");
        void refresh("/play/stamps");
      })
      .catch((caught: unknown) => setError(toFailure(caught)));
  }, [code]);

  if (error) return <Failure error={error} />;
  if (!claimed) return <Loading what="Checking the stamp" />;
  const place = findPlace(claimed.placeId)?.name ?? "this place";
  const count = Object.keys(trail?.collected ?? {}).length;
  return (
    <div className="stack">
      {pass && (
        <div className="trail-animal">
          <Walker seed={pass.seed} stamps={count} label="yours, with its new band" />
        </div>
      )}
      <p className="large">{claimed.isNew ? `${place} is yours. Your animal has a new band, and you have 10 XP.` : `You already have ${place}.`}</p>
      <Link to="/play/stamps">See what is left</Link>
    </div>
  );
}

export default function StampClaim() {
  const { code = "" } = useParams();
  return (
    <SignedIn>
      <Page title="Stamp trail" isNarrow>
        <Claim code={code} />
      </Page>
    </SignedIn>
  );
}
