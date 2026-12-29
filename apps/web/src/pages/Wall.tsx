import { Link } from "react-router";
import { Creature } from "../art/Creature.tsx";
import { Failure, Loading, useTitle } from "../components/parts.tsx";
import { useMe } from "../lib/fest.ts";
import { useApi } from "../lib/store.ts";
import "../styles/wall.css";

interface WallReply {
  creatures: { seed: string; stamps: number }[];
  total: number;
}

export default function Wall() {
  useTitle("The wall | Bitotsav");
  const { data, error, reload } = useApi<WallReply>("/wall");
  const { data: me } = useMe();
  const { data: mine } = useApi<{ seed: string }>(me ? "/pass" : null);
  return (
    <div className="mural on-palash">
      <h1>The wall</h1>
      <p className="large">
        In the villages around Hazaribagh, families comb animals into the wet clay of a wedding house. This one is painted by everyone at the fest, one animal each.
      </p>
      {!data && (error ? <Failure error={error} onRetry={reload} /> : <Loading />)}
      {data && (
        <>
          <p className="large">
            {data.total === 0 && "The wall is bare. "}
            {data.total > 0 && `${data.total} so far. `}
            {me?.name ? (
              <>
                Yours has a border. <Link to="/play/stamps">Collect stamps to fill it with pattern</Link>
              </>
            ) : (
              <Link to={me ? "/me?next=/wall" : "/login?next=/wall"}>{me ? "Add your name and join it" : "Sign in and add yours"}</Link>
            )}
          </p>
          <ul className="mural-grid">
            {data.creatures.map((creature) => (
              <li key={creature.seed} className={creature.seed === mine?.seed ? "mine" : undefined}>
                <Creature seed={creature.seed} stamps={creature.stamps} label={creature.seed === mine?.seed ? "yours" : `${creature.stamps} stamps`} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
