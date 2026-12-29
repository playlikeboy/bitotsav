import type { Me } from "@bitotsav/shared";
import { type FormEvent, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Alerts } from "../components/Alerts.tsx";
import { Install } from "../components/Install.tsx";
import { Failure, Field, Notice, Page, SignedIn } from "../components/parts.tsx";
import { ShownChoice } from "../components/ShownChoice.tsx";
import { api } from "../lib/api.ts";
import { useMe } from "../lib/fest.ts";
import { forgetGate } from "../lib/gate.ts";
import { forgetEverything, setData, useAction } from "../lib/store.ts";

const optional = (value: FormDataEntryValue | null) => String(value ?? "").trim() || undefined;

function Details({ me }: { me: Me }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  const [isSaved, setIsSaved] = useState(false);
  const save = useAction(async (form: FormData) => {
    const body = { name: form.get("name"), phone: form.get("phone"), college: optional(form.get("college")), roll: optional(form.get("roll")) };
    setData("/auth/me", await api<Me>("/me", { method: "PUT", body }));
    setIsSaved(true);
    if (next?.startsWith("/") && !next.startsWith("//")) void navigate(next, { replace: true });
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save.run(new FormData(event.currentTarget));
  };

  return (
    <form className="stack" onSubmit={submit} onChange={() => setIsSaved(false)}>
      <Field
        label="Full name"
        name="name"
        autoComplete="name"
        required
        minLength={2}
        maxLength={60}
        defaultValue={me.name ?? ""}
        readOnly={me.hasPass}
        hint={
          me.hasPass
            ? "This is on your pass now. The help desk can change it if you bring your college ID."
            : "As on your college ID. Your squad and your night pass carry it."
        }
      />
      <Field
        label="Phone"
        name="phone"
        type="tel"
        autoComplete="tel"
        required
        defaultValue={me.phone ?? ""}
        hint="Organisers see it if your squad enters their event. Nobody else does."
      />
      {me.isBit ? (
        <Field label="Roll number" name="roll" required defaultValue={me.roll ?? ""} readOnly={me.hasPass} placeholder="BTECH/10001/24" autoCapitalize="characters" />
      ) : (
        <Field label="College" name="college" autoComplete="organization" required maxLength={100} defaultValue={me.college ?? ""} readOnly={me.hasPass} />
      )}
      <Failure error={save.error} />
      {isSaved && <Notice tone="good">Saved.</Notice>}
      <button type="submit" className="btn" disabled={save.isBusy} aria-busy={save.isBusy}>
        {next ? "Save and continue" : "Save"}
      </button>
    </form>
  );
}

function Leave({ me }: { me: Me }) {
  const navigate = useNavigate();
  const [isSure, setIsSure] = useState(false);
  /** Leaves first: this page sends signed-out people to the sign-in page. */
  const leave = async () => {
    await navigate("/", { replace: true, flushSync: true });
    forgetEverything();
    // Sign-out has already worked, so a phone that blocks storage must not turn it into an error.
    await forgetGate().catch(() => undefined);
    setData("/auth/me", null);
  };
  const signOut = useAction(async () => {
    await api("/auth/logout", { method: "POST" });
    await leave();
  });
  const erase = useAction(async () => {
    await api("/me", { method: "DELETE" });
    await leave();
  });
  return (
    <section className="stack">
      <h2>Leaving</h2>
      <div className="row">
        <button type="button" className="btn btn-quiet" disabled={signOut.isBusy} aria-busy={signOut.isBusy} onClick={() => void signOut.run()}>
          Sign out
        </button>
        {!isSure && (
          <button type="button" className="btn btn-danger" onClick={() => setIsSure(true)}>
            Delete my account
          </button>
        )}
      </div>
      {isSure && (
        <div className="notice notice-bad stack" role="alert">
          <p>This deletes your pass, stamps, scores and details for good. You cannot undo it.</p>
          {me.hasPass && <p>Your pass stops working, and you cannot make another with this email for 4 days.</p>}
          <div className="row">
            <button type="button" className="btn btn-danger" disabled={erase.isBusy} aria-busy={erase.isBusy} onClick={() => void erase.run()}>
              Delete everything
            </button>
            <button type="button" className="link" onClick={() => setIsSure(false)}>
              Keep my account
            </button>
          </div>
        </div>
      )}
      <Failure error={signOut.error ?? erase.error} />
    </section>
  );
}

function Account() {
  const { data: me } = useMe();
  if (!me) return null;
  const isNew = !me.name;
  return (
    <Page
      title={isNew ? "One more step" : "Your details"}
      isNarrow
      lede={isNew ? "Tell us who you are, so your squad and your animal on the wall belong to you." : `Signed in as ${me.email}`}
    >
      <div className="stack-l">
        <Details key={me.id} me={me} />
        {!isNew && (
          <>
            <section className="stack" id="games">
              <h2>How you appear in games</h2>
              <ShownChoice me={me} />
            </section>
            <section className="stack">
              <h2>Alerts</h2>
              <Alerts />
            </section>
            <section className="stack">
              <h2>The app</h2>
              <Install />
            </section>
            <Leave me={me} />
          </>
        )}
      </div>
    </Page>
  );
}

export default function MePage() {
  return (
    <SignedIn>
      <Account />
    </SignedIn>
  );
}
