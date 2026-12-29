import { type ComponentType, useState } from "react";
import { Choices, Page, SignedIn } from "../components/parts.tsx";
import { useMe } from "../lib/fest.ts";
import { EventsPanel } from "./admin/EventsPanel.tsx";
import { LogPanel } from "./admin/LogPanel.tsx";
import { NewsPanel } from "./admin/NewsPanel.tsx";
import { NightListPanel } from "./admin/NightListPanel.tsx";
import { OverviewPanel } from "./admin/OverviewPanel.tsx";
import { PeoplePanel } from "./admin/PeoplePanel.tsx";
import { PrintPanel } from "./admin/PrintPanel.tsx";
import { SettingsPanel } from "./admin/SettingsPanel.tsx";
import "../styles/admin.css";

const PANELS = {
  overview: { label: "Overview", Panel: OverviewPanel },
  people: { label: "People", Panel: PeoplePanel },
  nights: { label: "Night pass list", Panel: NightListPanel },
  events: { label: "Events", Panel: EventsPanel },
  news: { label: "Announcements", Panel: NewsPanel },
  print: { label: "Print", Panel: PrintPanel },
  settings: { label: "Settings", Panel: SettingsPanel },
  log: { label: "Log", Panel: LogPanel },
} satisfies Record<string, { label: string; Panel: ComponentType }>;
type PanelId = keyof typeof PANELS;

const OPTIONS = (Object.keys(PANELS) as PanelId[]).map((value) => ({ value, label: PANELS[value].label }));

function AdminBody() {
  const { data: me } = useMe();
  const [panel, setPanel] = useState<PanelId>("overview");
  if (me?.role !== "admin") {
    return (
      <Page title="Admins only" isNarrow>
        <p>Your account cannot open this page.</p>
      </Page>
    );
  }
  const { Panel } = PANELS[panel];
  return (
    <Page title="Admin">
      <div className="stack-l">
        <div className="no-print">
          <Choices label="Section" options={OPTIONS} value={panel} onChange={setPanel} />
        </div>
        <Panel />
      </div>
    </Page>
  );
}

export default function Admin() {
  return (
    <SignedIn>
      <AdminBody />
    </SignedIn>
  );
}
