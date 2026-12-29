import { type Me, SHOWN, type Shown, shownAs } from "@bitotsav/shared";
import { Link, useLocation } from "react-router";
import { api } from "../lib/api.ts";
import { useMe, useSquad } from "../lib/fest.ts";
import { refreshUnder, setData, useAction } from "../lib/store.ts";
import { Failure } from "./parts.tsx";
import "../styles/boards.css";

const LABELS: Record<Shown, string> = {
  short: "First name and initial",
  name: "Full name",
  all: "Full name, college and squad",
};

/** A copy saved on the phone before this choice existed has no `shown`. */
const choiceOf = (me: Me): Shown => me.shown ?? "short";

/** Each option is drawn the way a board would draw it, so nobody has to guess what they agree to. */
export function ShownChoice({ me }: { me: Me }) {
  const { data: squad } = useSquad();
  const save = useAction(async (shown: Shown) => {
    setData("/auth/me", await api<Me>("/me/shown", { method: "PUT", body: { shown } }));
    void refreshUnder("/play/boards/");
  });
  return (
    <div className="stack">
      {/* biome-ignore lint/a11y/useSemanticElements: these are buttons, not form fields */}
      <div className="shown" role="group" aria-label="How you appear in games">
        {SHOWN.map((shown) => {
          const { name, detail } = shownAs({ name: me.name, college: me.college, squad: squad?.name ?? null, shown });
          return (
            <button key={shown} type="button" className="shown-option" aria-pressed={shown === choiceOf(me)} onClick={() => save.isBusy || void save.run(shown)}>
              <span className="small">{LABELS[shown]}</span>
              <span className="board-who">
                <bdi className="board-name">{name}</bdi>
                {detail && <bdi className="board-detail">{detail}</bdi>}
              </span>
            </button>
          );
        })}
      </div>
      <p className="small muted">
        Boards, the Dhol battle and the big screen are open to everyone, also without an account. Your phone number, email and roll number are never on them.
      </p>
      <Failure error={save.error} />
    </div>
  );
}

/** The same choice, folded away under a board or a game. */
export function ShownNote() {
  const { data: me } = useMe();
  const { data: squad } = useSquad();
  const { pathname, search } = useLocation();
  if (!me) return null;
  if (!me.name) {
    return (
      <p>
        You have not told us your name, so boards call you Someone. <Link to={`/me?next=${encodeURIComponent(pathname + search)}`}>Add your name</Link>
      </p>
    );
  }
  const { name, detail } = shownAs({ name: me.name, college: me.college, squad: squad?.name ?? null, shown: choiceOf(me) });
  return (
    <details className="shown-note">
      <summary>
        You appear as{" "}
        <strong>
          <bdi>{name}</bdi>
          {detail && (
            <>
              , <bdi>{detail}</bdi>
            </>
          )}
        </strong>{" "}
        <span className="shown-change">Change</span>
      </summary>
      <ShownChoice me={me} />
    </details>
  );
}
