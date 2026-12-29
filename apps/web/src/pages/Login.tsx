import type { Me } from "@bitotsav/shared";
import { type FormEvent, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { HumanCheck } from "../components/HumanCheck.tsx";
import { Failure, Field, Loading, Page } from "../components/parts.tsx";
import { api } from "../lib/api.ts";
import { useMe, useNow } from "../lib/fest.ts";
import { forgetEverything, setData, useAction } from "../lib/store.ts";

/** Only paths inside this site, so a crafted link cannot send people elsewhere after sign-in. */
const safeNext = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : "/");

const REASONS: readonly (readonly [string, string])[] = [
  ["/pass", "A night pass belongs to your account, so sign in first."],
  ["/squad", "Sign in so your squad knows who you are."],
  ["/events", "Sign in to enter events with your squad."],
  ["/play", "Sign in so your scores and stamps are kept."],
  ["/s/", "Sign in and this stamp is yours."],
];
const reasonFor = (next: string | null) => REASONS.find(([path]) => next?.startsWith(path))?.[1];

interface AskProps {
  email: string;
  onEmail: (email: string) => void;
  onSent: () => void;
}

function AskForCode({ email, onEmail, onSent }: AskProps) {
  const { data: now, error, reload } = useNow();
  const [token, setToken] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const ask = useAction(async () => {
    try {
      await api("/auth/otp", { method: "POST", body: { email, turnstile: token } });
      onSent();
    } finally {
      // Each check works once.
      setToken(null);
      setRound((count) => count + 1);
    }
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void ask.run();
  };

  return (
    <form className="stack" onSubmit={submit}>
      <Field
        label="Email"
        type="email"
        name="email"
        autoComplete="email"
        required
        value={email}
        onChange={(event) => onEmail(event.target.value)}
        hint="BIT students: use your bitmesra.ac.in address. The night pass list uses it too."
      />
      {now ? <HumanCheck key={round} siteKey={now.turnstileKey} onToken={setToken} /> : <Failure error={error} onRetry={reload} />}
      <Failure error={ask.error} />
      <button type="submit" className="btn" aria-busy={ask.isBusy} disabled={!token || ask.isBusy}>
        {ask.isBusy ? "Sending…" : "Email me a code"}
      </button>
      <p className="small muted">
        There is no password. We store your email to sign you in and nothing is sold or shared. <Link to="/privacy">Privacy</Link>
      </p>
    </form>
  );
}

interface EnterProps {
  email: string;
  onBack: () => void;
  onDone: (me: Me) => void;
}

function EnterCode({ email, onBack, onDone }: EnterProps) {
  const [code, setCode] = useState("");
  const verify = useAction(async () => {
    onDone(await api<Me>("/auth/verify", { method: "POST", body: { email, code: code.replace(/\D/g, "") } }));
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void verify.run();
  };
  return (
    <form className="stack" onSubmit={submit}>
      <p>
        We sent a code to <strong>{email}</strong>. It works for 10 minutes. Check spam if it is slow.
      </p>
      <Field
        label="Six-digit code"
        className="code-input"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        required
        autoFocus
        value={code}
        onChange={(event) => setCode(event.target.value)}
      />
      <Failure error={verify.error} />
      <button type="submit" className="btn" aria-busy={verify.isBusy} disabled={verify.isBusy || code.replace(/\D/g, "").length !== 6}>
        Sign in
      </button>
      <button type="button" className="link" onClick={onBack}>
        Use another email, or send a new code
      </button>
    </form>
  );
}

export default function Login() {
  const { data: me } = useMe();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [isSent, setIsSent] = useState(false);
  const next = safeNext(params.get("next"));

  const finish = (signedIn: Me) => {
    forgetEverything();
    setData("/auth/me", signedIn);
    void navigate(signedIn.name ? next : `/me?next=${encodeURIComponent(next)}`, { replace: true });
  };

  if (me === undefined) {
    return (
      <div className="page">
        <Loading />
      </div>
    );
  }
  if (me) return <Navigate to={next} replace />;
  return (
    <Page title="Sign in" lede={reasonFor(params.get("next"))} isNarrow>
      {isSent ? (
        <EnterCode email={email.trim()} onBack={() => setIsSent(false)} onDone={finish} />
      ) : (
        <AskForCode email={email} onEmail={setEmail} onSent={() => setIsSent(true)} />
      )}
    </Page>
  );
}
