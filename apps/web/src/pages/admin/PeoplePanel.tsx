import { formatId, GIVEN_ROLES, type PassStatus, type Role, type Tier } from "@bitotsav/shared";
import { type FormEvent, useDeferredValue, useState } from "react";
import { Choices, Failure, Loading, TableWrap } from "../../components/parts.tsx";
import { api } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/store.ts";
import { RosterForm } from "./RosterForm.tsx";

interface PersonRow {
  id: string;
  email: string;
  name: string | null;
  college: string | null;
  roll: string | null;
  role: Role;
  passId: string | null;
  tier: Tier | null;
  status: PassStatus | null;
}

const FILTERS = [
  { value: "all", label: "Everyone" },
  { value: "night", label: "Night requests" },
  { value: "waitlist", label: "Waitlist" },
  { value: "crew", label: "Crew and admins" },
] as const;
const ROLE_LABELS: Record<Role, string> = { attendee: "Attendee", crew: "Crew", admin: "Admin" };

function PassButtons({ row, onPatch, isBusy }: { row: PersonRow; onPatch: (patch: { status?: PassStatus; tier?: Tier }) => void; isBusy: boolean }) {
  if (!row.passId) return <span className="muted">No pass</span>;
  const button = (label: string, patch: { status?: PassStatus; tier?: Tier }) => (
    <button type="button" className="link" disabled={isBusy} onClick={() => onPatch(patch)}>
      {label}
    </button>
  );
  return (
    <div className="stack">
      <span className="nowrap">
        {formatId(row.passId)}, {row.tier}, {row.status}
      </span>
      <div className="row">
        {row.status === "active"
          ? button("Cancel pass", { status: "revoked" })
          : button(row.status === "waitlist" ? "Let off the waitlist" : "Restore pass", { status: "active" })}
        {row.tier === "day" ? button("Make night pass", { tier: "night" }) : button("Make day pass", { tier: "day" })}
      </div>
    </div>
  );
}

interface PersonNameProps {
  row: PersonRow;
  onSave: (name: string) => Promise<boolean>;
  isBusy: boolean;
}

/** A pass locks its owner's name, so the help desk fixes spelling here after seeing their ID. */
function PersonName({ row, onSave, isBusy }: PersonNameProps) {
  const [draft, setDraft] = useState<string>();
  if (draft === undefined) {
    return (
      <>
        <strong>{row.name ?? "No name yet"}</strong>{" "}
        {row.name && (
          <button type="button" className="link" aria-label={`Fix the name ${row.name}`} onClick={() => setDraft(row.name ?? "")}>
            Fix name
          </button>
        )}
      </>
    );
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await onSave(draft)) setDraft(undefined);
  };
  return (
    <form className="row" onSubmit={(event) => void submit(event)}>
      <input
        className="input"
        aria-label={`New name for ${row.name}`}
        required
        minLength={2}
        maxLength={60}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <button type="submit" className="btn btn-small" disabled={isBusy}>
        Save name
      </button>
      <button type="button" className="link" onClick={() => setDraft(undefined)}>
        Cancel
      </button>
    </form>
  );
}

export function PeoplePanel() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("all");
  const search = useDeferredValue(query.trim());
  const { data, error, reload } = useApi<PersonRow[]>(`/admin/people?q=${encodeURIComponent(search)}&filter=${filter}`);
  const change = useAction(async (path: string, body: unknown) => {
    await api(path, { method: "PATCH", body });
    reload();
  });
  return (
    <div className="stack-l">
      <section className="stack">
        <input
          className="input"
          type="search"
          aria-label="Search people"
          placeholder="Name, email, roll number or pass code"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Choices label="Show" options={FILTERS} value={filter} onChange={setFilter} />
        <Failure error={change.error ?? error} />
        {!data && <Loading />}
        {data && (
          <TableWrap label="People">
            <table>
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Pass</th>
                  <th scope="col">Role</th>
                </tr>
              </thead>
              <tbody>
                {data.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <PersonName row={row} isBusy={change.isBusy} onSave={(name) => change.run(`/admin/people/${row.id}`, { name })} />
                      <br />
                      {row.email}
                      <br />
                      <span className="muted">{[row.college, row.roll].filter(Boolean).join(", ")}</span>
                    </td>
                    <td>
                      <PassButtons row={row} isBusy={change.isBusy} onPatch={(patch) => void change.run(`/admin/passes/${row.passId}`, patch)} />
                    </td>
                    <td>
                      <select
                        aria-label={`Role for ${row.name ?? row.email}`}
                        title={row.role === "admin" ? "Admins are set on the server, not here" : undefined}
                        className="input"
                        value={row.role}
                        disabled={row.role === "admin" || change.isBusy}
                        onChange={(event) => void change.run(`/admin/people/${row.id}`, { role: event.target.value })}
                      >
                        {(row.role === "admin" ? (["admin"] as const) : GIVEN_ROLES).map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABELS[role]}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.length && <p>Nobody matches.</p>}
            {data.length === 50 && <p className="muted">Showing the newest 50. Search to narrow it down.</p>}
          </TableWrap>
        )}
      </section>
      <RosterForm />
    </div>
  );
}
