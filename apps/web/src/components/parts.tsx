import { type ComponentProps, type ReactNode, useEffect, useId } from "react";
import { Navigate, useLocation } from "react-router";
import { Creature } from "../art/Creature.tsx";
import type { Species } from "../art/creatures.ts";
import type { ApiFailure } from "../lib/api.ts";
import { useMe } from "../lib/fest.ts";

export const useTitle = (title: string): void =>
  useEffect(() => {
    document.title = title;
  }, [title]);

interface PageProps {
  title: string;
  /** Browser tab title, when the heading alone would be unclear. */
  tab?: string;
  lede?: ReactNode;
  isNarrow?: boolean;
  children: ReactNode;
}

export function Page({ title, tab, lede, isNarrow = false, children }: PageProps) {
  useTitle(tab ?? `${title} | Bitotsav`);
  return (
    <div className={`page ${isNarrow ? "page-narrow" : ""}`}>
      <header className="page-head">
        <h1>{title}</h1>
        {lede && <p className="large">{lede}</p>}
      </header>
      {children}
    </div>
  );
}

export const Failure = ({ error, onRetry }: { error: ApiFailure | undefined; onRetry?: () => void }) =>
  error ? (
    <div className="notice notice-bad" role="alert">
      <p>{error.message}</p>
      {onRetry && (
        <button type="button" className="link" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  ) : null;

export const Notice = ({ tone, children }: { tone?: "bad" | "good" | "haldi"; children: ReactNode }) => (
  <div className={`notice ${tone ? `notice-${tone}` : ""}`} role="status">
    {children}
  </div>
);

export const Empty = ({ species = "tortoise", children }: { species?: Species; children: ReactNode }) => (
  <div className="empty">
    <Creature seed="empty" species={species} stamps={2} />
    {children}
  </div>
);

export const Loading = ({ what = "Loading" }: { what?: string }) => (
  <p className="muted" role="status">
    {what}…
  </p>
);

/** A wide table that scrolls sideways on a phone. It takes focus so arrow keys can scroll it too. */
export const TableWrap = ({ label, children }: { label: string; children: ReactNode }) => (
  // biome-ignore lint/a11y/noNoninteractiveTabindex: without focus, people on a keyboard cannot scroll it
  <section className="table-wrap" aria-label={label} tabIndex={0}>
    {children}
  </section>
);

type FieldProps = Omit<ComponentProps<"input">, "id"> & { label: string; hint?: ReactNode };

export function Field({ label, hint, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      )}
    </div>
  );
}

interface ChoicesProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

export const Choices = <T extends string>({ label, options, value, onChange }: ChoicesProps<T>) => (
  // biome-ignore lint/a11y/useSemanticElements: these are buttons, not form fields
  <div className="choices" role="group" aria-label={label}>
    {options.map((option) => (
      <button key={option.value} type="button" className="choice" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
        {option.label}
      </button>
    ))}
  </div>
);

/** Sends people to sign in, and to finish their details, then back to where they were. */
export function SignedIn({ needsProfile = false, children }: { needsProfile?: boolean; children: ReactNode }) {
  const { data: me, error, reload } = useMe();
  const { pathname, search } = useLocation();
  const next = encodeURIComponent(pathname + search);
  if (me === undefined) {
    return <div className="page">{error ? <Failure error={error} onRetry={reload} /> : <Loading />}</div>;
  }
  if (me === null) return <Navigate to={`/login?next=${next}`} replace />;
  if (needsProfile && !(me.name && me.phone && me.college)) return <Navigate to={`/me?next=${next}`} replace />;
  return children;
}
