import { formatId, ZONE_LABELS, type Zone } from "@bitotsav/shared";
import { Failure, Loading } from "../../components/parts.tsx";
import { ago } from "../../lib/fest.ts";
import { useApi } from "../../lib/store.ts";

interface Overview {
  counts: Record<string, number>;
  conflicts: { id: string; passId: string | null; name: string | null; zone: Zone; result: string; at: number }[];
}
interface Stats {
  inside: Record<Zone, number>;
  arenaCapacity: number;
  recent: Record<string, number>;
}

const LABELS: Record<string, string> = {
  users: "Accounts",
  passes: "Active passes",
  waitlist: "On the waitlist",
  nightRequests: "Night requests",
  squads: "Squads",
  entries: "Event entries",
  roster: "On hostel list",
  phones: "Phones with alerts",
};

const Counts = ({ rows }: { rows: readonly [string, number | string][] }) => (
  <dl className="counts">
    {rows.map(([label, value]) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);

export function OverviewPanel() {
  const { data, error, reload } = useApi<Overview>("/admin/overview");
  const { data: stats } = useApi<Stats>("/crew/stats");
  if (!data) return error ? <Failure error={error} onRetry={reload} /> : <Loading />;
  const refused = Object.entries(stats?.recent ?? {}).filter(([result]) => result !== "admit" && result !== "exit");
  return (
    <div className="stack-l">
      {stats && (
        <section className="stack">
          <h2>At the gates</h2>
          <Counts
            rows={[
              ["Inside the campus", stats.inside.campus],
              ["In the arena", `${stats.inside.arena} of ${stats.arenaCapacity}`],
              ["Let in, last 15 min", stats.recent.admit ?? 0],
              ["Turned away, last 15 min", refused.reduce((sum, [, count]) => sum + count, 0)],
            ]}
          />
        </section>
      )}
      <section className="stack">
        <h2>So far</h2>
        <Counts rows={Object.entries(data.counts).map(([key, value]) => [LABELS[key] ?? key, value])} />
      </section>
      <section className="stack">
        <h2>Passes to check</h2>
        <p className="muted">Scans made without a signal that the server would have refused. Usually one pass used at two gates.</p>
        {data.conflicts.length ? (
          <ul className="rows">
            {data.conflicts.map((row) => (
              <li key={row.id}>
                <strong>{row.name ?? "Unknown"}</strong> {row.passId && formatId(row.passId)}, {ZONE_LABELS[row.zone]}, {row.result.replaceAll("_", " ")}, {ago(row.at)}
              </li>
            ))}
          </ul>
        ) : (
          <p>Nothing to check.</p>
        )}
      </section>
      <div>
        <button type="button" className="btn btn-quiet btn-small" onClick={reload}>
          Refresh
        </button>
      </div>
    </div>
  );
}
