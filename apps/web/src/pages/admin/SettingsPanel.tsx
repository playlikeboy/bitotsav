import type { FestSettings } from "@bitotsav/shared";
import { type FormEvent, useState } from "react";
import { Failure, Field, Loading, Notice } from "../../components/parts.tsx";
import { api } from "../../lib/api.ts";
import { refresh, setData, useAction, useApi } from "../../lib/store.ts";

const PATH = "/admin/settings";

function Form({ settings }: { settings: FestSettings }) {
  const [isSaved, setIsSaved] = useState(false);
  const save = useAction(async (form: FormData) => {
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const body: FestSettings = {
      editionName: text("editionName"),
      startDate: text("startDate") || null,
      days: Number(text("days")),
      passesOpen: form.has("passesOpen"),
      visitorsOpen: form.has("visitorsOpen"),
      visitorCap: Number(text("visitorCap")),
      arenaCapacity: Number(text("arenaCapacity")),
      helpEmail: text("helpEmail") || null,
    };
    setData(PATH, await api<FestSettings>(PATH, { method: "PUT", body }));
    await refresh("/now");
    setIsSaved(true);
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save.run(new FormData(event.currentTarget));
  };
  return (
    <form className="admin-form admin-form-two" onSubmit={submit} onChange={() => setIsSaved(false)}>
      <Field label="Name of this edition" name="editionName" required maxLength={40} defaultValue={settings.editionName} />
      <Field label="Help desk email" name="helpEmail" type="email" defaultValue={settings.helpEmail ?? ""} hint="Shown in the footer." />
      <Field label="First day" name="startDate" type="date" defaultValue={settings.startDate ?? ""} hint="Leave empty until the dates are announced." />
      <Field label="Number of days" name="days" type="number" min={1} max={7} required defaultValue={settings.days} />
      <Field
        label="Visitor passes"
        name="visitorCap"
        type="number"
        min={0}
        required
        defaultValue={settings.visitorCap}
        hint="After this many, visitors join a waitlist."
      />
      <Field label="Arena capacity" name="arenaCapacity" type="number" min={0} required defaultValue={settings.arenaCapacity} />
      <label className="check">
        <input type="checkbox" name="passesOpen" defaultChecked={settings.passesOpen} />
        Passes are open
      </label>
      <label className="check">
        <input type="checkbox" name="visitorsOpen" defaultChecked={settings.visitorsOpen} />
        Visitors from other colleges can get one
      </label>
      <div className="full stack">
        <Failure error={save.error} />
        {isSaved && <Notice tone="good">Saved.</Notice>}
        <div>
          <button type="submit" className="btn" disabled={save.isBusy}>
            Save settings
          </button>
        </div>
      </div>
    </form>
  );
}

export function SettingsPanel() {
  const { data, error, reload } = useApi<FestSettings>(PATH);
  if (!data) return error ? <Failure error={error} onRetry={reload} /> : <Loading />;
  return <Form settings={data} />;
}
