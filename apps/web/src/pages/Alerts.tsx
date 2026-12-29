import type { Announcement } from "@bitotsav/shared";
import { useEffect } from "react";
import { Link } from "react-router";
import { Alerts } from "../components/Alerts.tsx";
import { Icon } from "../components/icons.tsx";
import { Empty, Failure, Loading, Page } from "../components/parts.tsx";
import { markAlertsSeen, useAlerts } from "../lib/alerts.ts";
import { ago } from "../lib/fest.ts";

const Item = ({ alert }: { alert: Announcement }) => (
  <li className={`alert-item alert-${alert.kind}`}>
    <Icon name={alert.kind === "start" ? "play" : "bell"} />
    <div>
      <h3>{alert.url ? <Link to={alert.url}>{alert.title}</Link> : alert.title}</h3>
      {alert.body && <p>{alert.body}</p>}
      <p className="muted">
        {alert.kind === "start" ? "Event start" : "News"}, {ago(alert.createdAt)}
      </p>
    </div>
  </li>
);

function Inbox() {
  const { data, error, reload } = useAlerts();
  const newest = data?.[0]?.id ?? 0;
  useEffect(() => markAlertsSeen(newest), [newest]);
  if (!data) return error ? <Failure error={error} onRetry={reload} /> : <Loading />;
  if (!data.length) {
    return (
      <Empty species="peacock">
        <p>Nothing yet. News from the organisers and events about to start will show up here.</p>
      </Empty>
    );
  }
  return (
    <ul className="alert-list">
      {data.map((alert) => (
        <Item key={alert.id} alert={alert} />
      ))}
    </ul>
  );
}

export default function AlertsPage() {
  return (
    <Page title="Alerts">
      <div className="alert-layout">
        <section className="stack" aria-label="Latest alerts">
          <Inbox />
        </section>
        <section className="stack alert-settings">
          <h2>On this device</h2>
          <Alerts />
        </section>
      </div>
    </Page>
  );
}
