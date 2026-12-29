import type { PassStatus } from "@bitotsav/shared";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { Failure, Field, Notice } from "../../components/parts.tsx";
import { api } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/store.ts";

const PATH = "/admin/roster";
const BATCH = 500;
const EMAIL = /[^\s,;"'<>()]+@[^\s,;"'<>()]+\.[a-z]{2,}/gi;

/** Pulls the emails out of whatever was pasted, so a whole spreadsheet column or CSV works. */
export const findEmails = (text: string): string[] => [...new Set((text.match(EMAIL) ?? []).map((email) => email.toLowerCase()))];

const count = (total: number, one: string, many = `${one}s`) => `${total} ${total === 1 ? one : many}`;

/** Long lists go up in parts. The replies are added together, name by name. */
async function sendAll(path: string, emails: readonly string[]): Promise<Record<string, number>> {
  let totals: Record<string, number> = {};
  for (let i = 0; i < emails.length; i += BATCH) {
    const reply = await api<Record<string, number>>(path, { method: "POST", body: { emails: emails.slice(i, i + BATCH) }, timeoutMs: 60_000 });
    totals = { ...totals, ...Object.fromEntries(Object.entries(reply).map(([key, value]) => [key, (totals[key] ?? 0) + value])) };
  }
  return totals;
}

function EditList({ onChange }: { onChange: () => void }) {
  const [text, setText] = useState("");
  const [isSure, setIsSure] = useState(false);
  const [outcome, setOutcome] = useState<string>();
  const emails = findEmails(text);
  const finish = (message: string) => {
    setOutcome(message);
    setText("");
    setIsSure(false);
    onChange();
  };
  const edit = (next: string) => {
    setText(next);
    setIsSure(false);
    setOutcome(undefined);
  };
  const add = useAction(async () => {
    const { added = 0 } = await sendAll(PATH, emails);
    const known = emails.length - added;
    finish(`${count(added, "email")} added.${known ? ` ${known} ${known === 1 ? "was" : "were"} already on the list.` : ""}`);
  });
  const remove = useAction(async () => {
    const { removed = 0, passes = 0 } = await sendAll(`${PATH}/remove`, emails);
    finish(`${count(removed, "email")} taken off. ${count(passes, "pass", "passes")} cancelled.`);
  });
  /** Only the addresses are kept from a file, so names and room numbers in it never leave this computer. */
  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const { target } = event;
    const file = target.files?.[0];
    if (file) edit([...findEmails(text), ...findEmails(await file.text())].join("\n"));
    target.value = "";
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void add.run();
  };
  const isBusy = add.isBusy || remove.isBusy;
  return (
    <form className="stack" onSubmit={submit}>
      <h2>Add or take off people</h2>
      <div className="field">
        <label htmlFor="roster">Emails</label>
        <textarea id="roster" value={text} onChange={(event) => edit(event.target.value)} aria-describedby="roster-hint" />
        <p id="roster-hint" className="field-hint">
          Paste one or thousands, in any shape. For BIT students use the bitmesra.ac.in address.
        </p>
      </div>
      <Field label="Or pick a CSV or text file" type="file" accept=".csv,.txt,text/csv,text/plain" onChange={(event) => void readFile(event)} />
      <Failure error={add.error ?? remove.error} />
      {outcome && <Notice tone="good">{outcome}</Notice>}
      <div className="row">
        <button type="submit" className="btn" disabled={!emails.length || isBusy} aria-busy={isBusy}>
          {add.isBusy ? "Adding…" : `Add ${count(emails.length, "email")}`}
        </button>
        <button type="button" className="btn btn-danger" disabled={!emails.length || isBusy || isSure} aria-busy={isBusy} onClick={() => setIsSure(true)}>
          Take off the list
        </button>
      </div>
      {isSure && (
        <div className="notice notice-bad stack" role="alert">
          <p>This takes {count(emails.length, "email")} off the list and cancels any night pass they have made.</p>
          <div className="row">
            <button type="button" className="btn btn-danger" disabled={isBusy} aria-busy={isBusy} onClick={() => void remove.run()}>
              {remove.isBusy ? "Taking off…" : "Take off and cancel passes"}
            </button>
            <button type="button" className="link" onClick={() => setIsSure(false)}>
              Keep them
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

interface Answer {
  email: string;
  isListed: boolean;
  pass: PassStatus | null;
}

const PASS_WORDS: Record<PassStatus, string> = { active: "They have made their pass.", revoked: "Their pass was cancelled." };

function CheckOne() {
  const [email, setEmail] = useState("");
  const [answer, setAnswer] = useState<Answer>();
  const check = useAction(async () => setAnswer({ email, ...(await api<Omit<Answer, "email">>(`${PATH}/check`, { method: "POST", body: { email } })) }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void check.run();
  };
  return (
    <form className="stack" onSubmit={submit}>
      <h2>Is someone on it?</h2>
      <Field label="Their email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
      <Failure error={check.error} />
      {answer && (
        <Notice tone={answer.isListed ? "good" : "haldi"}>
          {answer.email} is {answer.isListed ? "on the list" : "not on the list"}. {answer.pass ? PASS_WORDS[answer.pass] : "They have not made a pass."}
        </Notice>
      )}
      <div>
        <button type="submit" className="btn btn-quiet" disabled={check.isBusy} aria-busy={check.isBusy}>
          Check
        </button>
      </div>
    </form>
  );
}

export function NightListPanel() {
  const { data, error, reload } = useApi<{ count: number }>(PATH);
  return (
    <div className="stack-l">
      <section className="stack">
        <p className="large">{data ? `${count(data.count, "person", "people")} can make a night pass.` : "Counting…"}</p>
        <p>
          Put hostel residents and invited guests here. Nobody else can make a night pass, and day events need none. We keep a scrambled fingerprint of each email and not
          the email, so this page can check an address but cannot show you the list.
        </p>
        <Failure error={error} onRetry={reload} />
      </section>
      <EditList onChange={reload} />
      <CheckOne />
    </div>
  );
}
