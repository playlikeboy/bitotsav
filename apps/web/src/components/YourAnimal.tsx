import { useMemo, useState } from "react";
import { Link } from "react-router";
import { drawCreature, type Species } from "../art/creatures.ts";
import { Walker } from "../art/Walker.tsx";
import { useMe } from "../lib/fest.ts";
import { useSettled } from "../lib/settled.ts";
import "../styles/landing.css";

const LONGEST_NAME = 40;
const TYPING_PAUSE_MS = 300;
const SOMEONE = "Bitotsav";
const AS: Record<Species, string> = {
  elephant: "an elephant",
  peacock: "a peacock",
  bull: "a bull",
  fish: "a fish",
  deer: "a deer",
  tortoise: "a tortoise",
};

/** Type a name and an animal is painted for it. A small taste of the wall that everyone who signs in joins. */
export function YourAnimal() {
  const { data: me } = useMe();
  const [name, setName] = useState("");
  const shown = useSettled(name.trim().replace(/\s+/g, " "), TYPING_PAUSE_MS);
  const seed = shown.toLowerCase() || SOMEONE;
  const { species } = useMemo(() => drawCreature(seed), [seed]);
  return (
    <section className="band on-haldi yours">
      <div className="band-in split">
        <div className="stack">
          <h2>Everyone here is an animal</h2>
          <p className="large">Six kinds, and never the same lines twice. Type a name and see one painted.</p>
          <label className="field yours-name">
            <span>Name</span>
            <input value={name} maxLength={LONGEST_NAME} autoComplete="off" spellCheck={false} onChange={(change) => setName(change.target.value)} />
          </label>
          <p className="yours-says" role="status">
            {shown ? (
              <>
                <bdi>{shown}</bdi> walks as {AS[species]}.
              </>
            ) : (
              "The name stays on this page."
            )}
          </p>
          <div className="row">
            <Link to={me ? "/wall" : "/login?next=/wall"} className="btn">
              {me ? "Find yours on the wall" : "Get your own"}
            </Link>
            {!me && (
              <Link to="/wall" className="btn btn-quiet">
                See the wall
              </Link>
            )}
          </div>
        </div>
        <div className="yours-animal" key={seed}>
          <Walker seed={seed} />
        </div>
      </div>
    </section>
  );
}
