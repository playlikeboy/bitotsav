import { useEffect, useRef, useState } from "react";
import { PAST_ARTISTS } from "../lib/pastArtists.ts";
import "../styles/landing.css";

/** The thin strip across the middle of the screen where the light falls. */
const IN_THE_LIGHT = "-49% 0px -49% 0px";

/** A lamp on the right, and its cone of comb lines. It stays in the middle of the screen while the names go by. */
const FollowSpot = () => (
  <div className="spot" aria-hidden="true">
    <svg viewBox="0 0 1000 300" preserveAspectRatio="none" className="spot-cone" aria-hidden="true">
      <path d="M1000 138 0 0v300l1000-138z" className="spot-light" />
      <path d="M1000 143 0 60M1000 147 0 115M1000 150H0M1000 153 0 185M1000 157 0 240" className="spot-comb" />
    </svg>
    <svg viewBox="0 0 90 80" className="spot-lamp" aria-hidden="true">
      <path d="M4 12h34l14 10h22v36H52L38 68H4zM74 30h16v20H74z" />
      <path d="M14 20v40M23 20v40M32 20v40" className="spot-vents" />
    </svg>
  </div>
);

/** Everyone who has headlined the fest. Each name lights up as it passes through the stage light. */
export function PastArtists() {
  const list = useRef<HTMLOListElement>(null);
  const [lit, setLit] = useState(0);
  useEffect(() => {
    if (!list.current) return undefined;
    const rows = [...list.current.children];
    const light = new IntersectionObserver(
      (sightings) => {
        const entered = sightings.find((sighting) => sighting.isIntersecting);
        if (entered) setLit(rows.indexOf(entered.target));
      },
      { rootMargin: IN_THE_LIGHT },
    );
    for (const row of rows) light.observe(row);
    return () => light.disconnect();
  }, []);
  return (
    <div className="artists">
      <div className="band-in artists-head">
        <h2>They have stood on this stage</h2>
        <p className="large">Whoever comes in 2027 joins this wall.</p>
      </div>
      <div className="artists-wall">
        <FollowSpot />
        <ol ref={list}>
          {PAST_ARTISTS.map(({ year, name, also }, index) => (
            <li key={year} data-lit={index === lit || undefined}>
              <span className="artist-year">{year}</span>
              <span className="artist-name" data-name={name}>
                {name}
              </span>
              {also && <span className="artist-also">{also}</span>}
            </li>
          ))}
        </ol>
      </div>
      <p className="band-in artists-note muted">Some years are missing, because we could not confirm who played.</p>
    </div>
  );
}
