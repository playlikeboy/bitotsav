import { Failure, Loading, TableWrap } from "../../components/parts.tsx";
import { ago } from "../../lib/fest.ts";
import { useApi } from "../../lib/store.ts";

interface LogRow {
  id: number;
  action: string;
  target: string | null;
  detail: string | null;
  at: number;
  actor: string | null;
}

export function LogPanel() {
  const { data, error, reload } = useApi<LogRow[]>("/admin/audit");
  if (!data) return error ? <Failure error={error} onRetry={reload} /> : <Loading />;
  return (
    <TableWrap label="What the crew changed">
      <table>
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Who</th>
            <th scope="col">What</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.id}>
              <td className="nowrap">{ago(row.at)}</td>
              <td>{row.actor ?? "Deleted account"}</td>
              <td>
                {row.action} {row.target} <span className="muted">{row.detail}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}
