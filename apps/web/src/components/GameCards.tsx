import { Link } from "react-router";
import { Walker } from "../art/Walker.tsx";
import "../styles/home.css";

const DholCard = () => (
  <Link to="/play/dhol" className="game game-dhol">
    <svg viewBox="0 0 160 100" className="game-art" aria-hidden="true">
      <path d="M30 34c0-16 100-16 100 0v34c0 16-100 16-100 0zM30 34c0 16 100 16 100 0M42 44l14 32M56 46l14 34M74 47l12 34M92 47l10 32M108 45l8 28M8 8l34 20M152 8l-34 20" />
    </svg>
    <div>
      <h3>Dhol battle</h3>
      <p>Two sides, one rope. Drum faster than the other half of the fest for 20 seconds.</p>
    </div>
  </Link>
);

/** The home page has a dhol of its own, so there the first card is left out. */
export const GameCards = ({ hasDhol = true }: { hasDhol?: boolean }) => (
  <div className={`games ${hasDhol ? "" : "games-three"}`}>
    {hasDhol && <DholCard />}
    <Link to="/play/where" className="game game-where">
      <svg viewBox="0 0 160 100" className="game-art" aria-hidden="true">
        <path d="M80 92C58 68 48 54 48 38a32 32 0 0 1 64 0c0 16-10 30-32 54ZM80 48a11 11 0 1 0 0-22 11 11 0 0 0 0 22ZM8 92h40M112 92h40M20 78h20M122 78h18" />
      </svg>
      <div>
        <h3>Where in BIT?</h3>
        <p>Five clues a day. Drop a pin on the campus map for each one.</p>
      </div>
    </Link>
    <Link to="/play/stamps" className="game game-stamps on-deep">
      <svg viewBox="0 0 160 100" className="game-art" aria-hidden="true">
        <path d="M20 88q20-30 40-10t40-20 40-30M20 88h.1M60 78h.1M100 58h.1M140 28h.1" />
        <path d="M20 88h.1M60 78h.1M100 58h.1M140 28h.1" strokeWidth="14" />
      </svg>
      <div>
        <h3>Stamp trail</h3>
        <p>Eight codes are hidden around campus. Each one combs a new band into your animal.</p>
      </div>
    </Link>
    <Link to="/wall" className="game game-wall on-haldi">
      <Walker seed="card" species="peacock" className="game-creature" />
      <div>
        <h3>The wall</h3>
        <p>One animal for each of us, painted together on one long wall.</p>
      </div>
    </Link>
  </div>
);
