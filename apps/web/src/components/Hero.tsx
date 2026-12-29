import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { FallenPetals } from "../art/Bloom.tsx";
import { CombWall } from "../art/CombWall.tsx";
import { Drift } from "../art/Drift.tsx";
import { Herd } from "../art/Herd.tsx";
import { Logo } from "../art/Logo.tsx";
import { daysToGo, festDates, useNow } from "../lib/fest.ts";
import { useIsStill } from "../lib/motion.ts";
import { loadFilm, shouldPlayFilm } from "../lib/opening.ts";
import { Opening } from "./Opening.tsx";
import "../styles/home.css";

// Ask for the film while the rest of the page is still starting, so that it can begin at once.
if (location.pathname === "/" && shouldPlayFilm()) loadFilm().catch(() => undefined);

/** Where the opening is: not on, covering the page, or uncovering it. */
type Curtain = "none" | "closed" | "opening";

function Words() {
  const { data: now } = useNow();
  const settings = now?.settings;
  const dates = settings && festDates(settings);
  const left = daysToGo(settings?.startDate);
  return (
    <div className="wall-words">
      <h1>
        <Logo hasYear isCombed className="logo-grows" />
        <span className="sr-only">Bitotsav 2027, the cultural fest of BIT Mesra</span>
      </h1>
      <div className="wall-lede">
        <p>
          <strong>BIT Mesra’s cultural fest.</strong> Three days of music, theatre, dance and competitions on a campus in the forest outside Ranchi.{" "}
          {dates ? `${dates}.` : "The 2027 dates are not out yet."}
          {left && ` ${left} ${left === 1 ? "day" : "days"} to go.`}
        </p>
        <div className="row">
          <Link to="/events" className="btn">
            See the events
          </Link>
          <Link to="/pass" className="btn btn-quiet">
            Night pass
          </Link>
        </div>
      </div>
    </div>
  );
}

/** The first screen: a painted wall with the herd walking along it, and the opening on top the first time. */
export function Hero({ onOpen }: { onOpen: () => void }) {
  const [curtain, setCurtain] = useState<Curtain>(() => (shouldPlayFilm() ? "closed" : "none"));
  const [hasPlayed, setHasPlayed] = useState(curtain !== "none");
  const [isWalking, setIsWalking] = useState(true);
  const isStill = useIsStill();

  const uncover = useCallback(() => setCurtain("opening"), []);
  const finish = useCallback(() => {
    setCurtain("none");
    onOpen();
  }, [onOpen]);
  // Someone can ask their phone for less motion while the film runs. The page below must still wake up.
  useEffect(() => {
    if (isStill && curtain !== "none") finish();
  }, [isStill, curtain, finish]);
  const replay = () => {
    scrollTo(0, 0);
    setHasPlayed(true);
    setIsWalking(true);
    setCurtain("closed");
  };
  const isMoving = isWalking && curtain !== "closed";

  return (
    <>
      <CombWall isWaiting={curtain === "closed"} hasLogo={hasPlayed}>
        {!isStill && <Drift isFalling={isMoving} />}
        <Words />
        <Herd isWalking={isMoving} onToggle={() => setIsWalking(!isWalking)} onReplay={replay} />
        <FallenPetals />
      </CombWall>
      {curtain !== "none" && !isStill && <Opening onUncover={uncover} onEnd={finish} />}
    </>
  );
}
