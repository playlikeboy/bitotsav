import { Link } from "react-router";
import { Empty, Failure, Loading, Page, TableWrap } from "../components/parts.tsx";
import { useEvents, useSquad } from "../lib/fest.ts";
import { useApi } from "../lib/store.ts";

export interface Board {
  squads: { id: string; name: string; points: number; wins: number }[];
  results: { eventId: string; position: number; squad: string; points: number }[];
}

export default function Leaderboard() {
  const { data, error, reload } = useApi<Board>("/leaderboard");
  const { data: events } = useEvents();
  const { data: mine } = useSquad();
  const finished = events?.filter((event) => data?.results.some((result) => result.eventId === event.id)) ?? [];
  return (
    <Page title="Leaderboard" lede="Squads score in formal and informal events. Flagship winners take the prize instead of points.">
      {!data && (error ? <Failure error={error} onRetry={reload} /> : <Loading />)}
      {data && !data.squads.length && (
        <Empty species="bull">
          <p>No results yet. The first ones land here as soon as judges hand them in.</p>
          <Link to="/events">See the events</Link>
        </Empty>
      )}
      {data && data.squads.length > 0 && (
        <div className="stack-l">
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
                {data.squads.map((squad) => (
                  <tr key={squad.id} className={squad.id === mine?.id ? "mine" : undefined}>
                    <td>{data.squads.filter((other) => other.points > squad.points).length + 1}</td>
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
      )}
    </Page>
  );
}
