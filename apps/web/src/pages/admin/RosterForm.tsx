import { type FormEvent, useState } from "react";
import { Failure, Notice } from "../../components/parts.tsx";
import { api } from "../../lib/api.ts";
import { useAction } from "../../lib/store.ts";

const BATCH = 500;
const EMAIL = /[^\s,;"'<>()]+@[^\s,;"'<>()]+\.[a-z]{2,}/gi;

/** Pulls the emails out of whatever was pasted, so a whole spreadsheet column or CSV works. */
export const findEmails = (text: string): string[] => [...new Set((text.match(EMAIL) ?? []).map((email) => email.toLowerCase()))];

export function RosterForm() {
  const [text, setText] = useState("");
  const [added, setAdded] = useState<number>();
  const emails = findEmails(text);
  const save = useAction(async () => {
    let total = 0;
    for (let i = 0; i < emails.length; i += BATCH) {
      const reply = await api<{ added: number }>("/admin/roster", { method: "POST", body: { emails: emails.slice(i, i + BATCH) }, timeoutMs: 60_000 });
      total += reply.added;
    }
    setAdded(total);
    setText("");
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save.run();
  };
  return (
    <form className="stack" onSubmit={submit}>
      <h2>Hostel list</h2>
      <p>
        Paste the emails of students living on the main campus. They get night passes by themselves. Only a scrambled fingerprint of each email is stored, so please do
        not share the list anywhere else.
      </p>
      <div className="field">
        <label htmlFor="roster">Emails</label>
        <textarea id="roster" value={text} onChange={(event) => setText(event.target.value)} />
      </div>
      <Failure error={save.error} />
      {added !== undefined && <Notice tone="good">{added} new emails added.</Notice>}
      <div>
        <button type="submit" className="btn" disabled={!emails.length || save.isBusy}>
          {save.isBusy ? "Adding…" : `Add ${emails.length} emails`}
        </button>
      </div>
    </form>
  );
}
