import { Link } from "react-router";
import { useEvents, useSquad } from "../lib/fest.ts";
import { useApi } from "../lib/store.ts";
import { Empty, Failure, Loading, TableWrap } from "./parts.tsx";

export interface SquadStandings {
  squads: { id: string; name: string; points: number; wins: number }[];
  results: { eventId: string; position: number; squad: string; points: number }[];
}

function SquadTable({ squads }: Pick<SquadStandings, "squads">) {
  const { data: mine } = useSquad();
  return (
    <TableWrap label="Squads by points">
      <table>
        <thead>
          <tr>
            <th scope="col">Rank</th>
            <th scope="col">Squad</th>
            <th scope="col" className="num">
              Wins
            </th>
            <th scope="col" className="num">
              Points
            </th>
          </tr>
        </thead>
        <tbody>
          {squads.map((squad) => (
            <tr key={squad.id} className={squad.id === mine?.id ? "mine" : undefined}>
              <td>{squads.filter((other) => other.points > squad.points).length + 1}</td>
              <td>
                <strong>{squad.name}</strong>
                {squad.id === mine?.id && " (you)"}
              </td>
              <td className="num">{squad.wins}</td>
              <td className="num">{squad.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

/** Squads by points, then who won what. */
export function SquadBoard() {
  const { data, error, reload } = useApi<SquadStandings>("/leaderboard");
  const { data: events } = useEvents();
  if (!data) return error ? <Failure error={error} onRetry={reload} /> : <Loading />;
  if (!data.squads.length) {
    return (
      <Empty species="bull">
        <p>No results yet. The first ones land here as soon as judges hand them in.</p>
        <Link to="/events">See the events</Link>
      </Empty>
    );
  }
  const finished = events?.filter((event) => data.results.some((result) => result.eventId === event.id)) ?? [];
  return (
    <div className="stack-l">
      <SquadTable squads={data.squads} />
      <section className="stack">
        <h2>Results by event</h2>
        <ul className="rows">
          {finished.map((event) => (
            <li key={event.id}>
              <h3>{event.name}</h3>
              <p>
                {data.results
                  .filter((result) => result.eventId === event.id)
                  .map((result) => `${result.position}. ${result.squad}`)
                  .join("   ")}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
