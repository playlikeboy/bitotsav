import { type FormEvent, useState } from "react";
import { Failure, Field, Notice } from "../../components/parts.tsx";
import { api } from "../../lib/api.ts";
import { ago, useNow } from "../../lib/fest.ts";
import { refresh, useAction } from "../../lib/store.ts";

export function NewsPanel() {
  const { data: now } = useNow();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [isUrgent, setIsUrgent] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const send = useAction(async () => {
    await api("/admin/announcements", { method: "POST", body: { title, body, urgent: isUrgent } });
    setTitle("");
    setBody("");
    setIsUrgent(false);
    setIsSent(true);
    await refresh("/now");
  });
  const remove = useAction(async (id: number) => {
    await api(`/admin/announcements/${id}`, { method: "DELETE" });
    await refresh("/now");
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send.run();
  };
  return (
    <div className="stack-l">
      <form className="stack" onSubmit={submit} onChange={() => setIsSent(false)}>
        <Field label="Headline" required minLength={3} maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} />
        <div className="field">
          <label htmlFor="news-body">Details</label>
          <textarea id="news-body" maxLength={400} value={body} onChange={(event) => setBody(event.target.value)} />
        </div>
        <label className="check">
          <input type="checkbox" checked={isUrgent} onChange={(event) => setIsUrgent(event.target.checked)} />
          Also buzz every phone that has alerts on
        </label>
        <Failure error={send.error} />
        {isSent && <Notice tone="good">Announced.</Notice>}
        <div>
          <button type="submit" className="btn" disabled={send.isBusy}>
            Announce
          </button>
        </div>
      </form>
      <section className="stack">
        <h2>Sent</h2>
        <Failure error={remove.error} />
        <ul className="rows">
          {now?.announcements.map((item) => (
            <li key={item.id} className="spread">
              <span>
                <strong>{item.title}</strong>
                {item.urgent && " (buzzed)"}
                <br />
                <span className="muted">{ago(item.createdAt)}</span>
              </span>
              <button type="button" className="link" disabled={remove.isBusy} onClick={() => void remove.run(item.id)}>
                Take down
              </button>
            </li>
          ))}
        </ul>
        {now && !now.announcements.length && <p>Nothing yet.</p>}
      </section>
    </div>
  );
}
