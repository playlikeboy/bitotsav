import type { Announcement, FestSettings } from "@bitotsav/shared";
import { type FormEvent, useState } from "react";
import { Failure, Field, Loading, Notice } from "../../components/parts.tsx";
import { useAlerts } from "../../lib/alerts.ts";
import { api } from "../../lib/api.ts";
import { ago, useEvents } from "../../lib/fest.ts";
import { refresh, setData, useAction, useApi } from "../../lib/store.ts";

const SETTINGS = "/admin/settings";
const refreshNews = () => Promise.all([refresh("/now"), refresh("/alerts")]);

const PAGES: readonly { url: string; label: string }[] = [
  { url: "/events", label: "All events" },
  { url: "/map", label: "Map" },
  { url: "/play", label: "Games" },
  { url: "/leaderboard", label: "Leaderboard" },
  { url: "/pass", label: "Night pass" },
  { url: "/squad", label: "Squad" },
];

function OpensField({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const { data: events } = useEvents();
  return (
    <div className="field">
      <label htmlFor="news-url">Opens</label>
      <select id="news-url" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">The alerts page</option>
        <optgroup label="Pages">
          {PAGES.map((page) => (
            <option key={page.url} value={page.url}>
              {page.label}
            </option>
          ))}
        </optgroup>
        <optgroup label="Events">
          {events?.map((event) => (
            <option key={event.id} value={`/events/${event.id}`}>
              {event.name}
            </option>
          ))}
        </optgroup>
      </select>
    </div>
  );
}

const phoneCount = (phones: number | undefined) => {
  if (phones === undefined) return "";
  return phones === 1 ? "1 phone has alerts on." : `${phones} phones have alerts on.`;
};

function Compose() {
  const { data: overview } = useApi<{ counts: { phones: number } }>("/admin/overview");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [toPhones, setToPhones] = useState(true);
  const [isSent, setIsSent] = useState(false);
  const send = useAction(async () => {
    await api("/admin/announcements", { method: "POST", body: { title, body, url: url || null, toPhones } });
    setTitle("");
    setBody("");
    setUrl("");
    setToPhones(true);
    setIsSent(true);
    await refreshNews();
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send.run();
  };
  return (
    <form className="stack" onSubmit={submit} onChange={() => setIsSent(false)}>
      <Field label="Headline" required minLength={3} maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} />
      <div className="field">
        <label htmlFor="news-body">Details</label>
        <textarea id="news-body" maxLength={400} value={body} onChange={(event) => setBody(event.target.value)} />
      </div>
      <OpensField value={url} onChange={setUrl} />
      <div>
        <label className="check">
          <input type="checkbox" checked={toPhones} onChange={(event) => setToPhones(event.target.checked)} aria-describedby="news-reach" />
          Send to phones
        </label>
        <p id="news-reach" className="field-hint">
          {toPhones ? `${phoneCount(overview?.counts.phones)} Everyone with Bitotsav open sees it too.` : "It only joins the news on the home page and the alerts page."}
        </p>
      </div>
      <Failure error={send.error} />
      {isSent && <Notice tone="good">Announced.</Notice>}
      <div>
        <button type="submit" className="btn" disabled={send.isBusy} aria-busy={send.isBusy}>
          Announce
        </button>
      </div>
    </form>
  );
}

function StartForm({ settings }: { settings: FestSettings }) {
  const [isSaved, setIsSaved] = useState(false);
  const save = useAction(async (form: FormData) => {
    const body = { startAlerts: form.has("startAlerts"), alertMinutes: Number(form.get("alertMinutes")) };
    setData(SETTINGS, await api<FestSettings>(SETTINGS, { method: "PUT", body }));
    setIsSaved(true);
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save.run(new FormData(event.currentTarget));
  };
  return (
    <form className="stack" onSubmit={submit} onChange={() => setIsSaved(false)}>
      <p>
        Phones are told by themselves when an event is about to start. Events that start together share one alert. A delayed event is announced when you set it to live.
      </p>
      {!settings.startDate && <Notice tone="haldi">These begin once the first day is set, under Settings.</Notice>}
      <label className="check">
        <input type="checkbox" name="startAlerts" defaultChecked={settings.startAlerts} />
        Announce event starts
      </label>
      <Field label="Minutes before the start" name="alertMinutes" type="number" min={0} max={60} required defaultValue={settings.alertMinutes} />
      <Failure error={save.error} />
      {isSaved && <Notice tone="good">Saved.</Notice>}
      <div>
        <button type="submit" className="btn btn-quiet" disabled={save.isBusy} aria-busy={save.isBusy}>
          Save event starts
        </button>
      </div>
    </form>
  );
}

function Starts() {
  const { data, error, reload } = useApi<FestSettings>(SETTINGS);
  if (!data) return error ? <Failure error={error} onRetry={reload} /> : <Loading />;
  return <StartForm settings={data} />;
}

const describe = ({ kind, toPhones, createdAt }: Announcement) =>
  `${kind === "start" ? "Event start" : "News"}, ${toPhones ? "sent to phones" : "not sent to phones"}, ${ago(createdAt)}`;

function Sent() {
  const { data, error, reload } = useAlerts();
  const remove = useAction(async (id: number) => {
    await api(`/admin/announcements/${id}`, { method: "DELETE" });
    await refreshNews();
  });
  if (!data) return error ? <Failure error={error} onRetry={reload} /> : <Loading />;
  return (
    <>
      <Failure error={remove.error} />
      <ul className="rows">
        {data.map((item) => (
          <li key={item.id} className="spread">
            <span>
              <strong>{item.title}</strong>
              <br />
              <span className="muted">{describe(item)}</span>
            </span>
            <button type="button" className="link" disabled={remove.isBusy} onClick={() => void remove.run(item.id)}>
              Take down<span className="sr-only"> {item.title}</span>
            </button>
          </li>
        ))}
      </ul>
      {!data.length && <p>Nothing yet.</p>}
    </>
  );
}

export function NewsPanel() {
  return (
    <div className="stack-l">
      <Compose />
      <section className="stack">
        <h2>Event starts</h2>
        <Starts />
      </section>
      <section className="stack">
        <h2>Sent</h2>
        <p className="muted">Taking one down removes it from the site and stops it going to more phones. Phones that already showed it keep it.</p>
        <Sent />
      </section>
    </div>
  );
}
