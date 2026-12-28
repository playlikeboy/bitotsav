import { useState } from "react";
import { Link } from "react-router";
import { CampusMap, type Pin } from "../components/CampusMap.tsx";
import { Failure, Loading, Page } from "../components/parts.tsx";
import { api } from "../lib/api.ts";
import { useMe } from "../lib/fest.ts";
import { refresh, useAction, useApi } from "../lib/store.ts";
import "../styles/play.css";

type Point = [number, number];

interface Round {
  day: string;
  clues: { id: string; text: string }[];
  played: number | null;
  board: { name: string; points: number }[];
}
interface Outcome {
  total: number;
  results: { clueId: string; metres: number; points: number; answer: { name: string; at: Point } }[];
}

const MAX_TOTAL = 500;
const draftKey = (day: string) => `where-${day}`;

/** Pins survive the trip to the sign-in page. */
function readDraft(day: string): Record<string, Point> {
  try {
    return JSON.parse(sessionStorage.getItem(draftKey(day)) ?? "{}") as Record<string, Point>;
  } catch {
    return {};
  }
}

const Board = ({ board }: { board: Round["board"] }) =>
  board.length ? (
    <section className="stack">
      <h2>Best today</h2>
      <ol className="rows board-list">
        {board.map((row, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: two people can share a name and score
          <li key={`${row.name}-${index}`}>
            <span>{row.name}</span>
            <strong>{row.points}</strong>
          </li>
        ))}
      </ol>
    </section>
  ) : null;

function Result({ outcome, guesses, clues }: { outcome: Outcome; guesses: Record<string, Point>; clues: Round["clues"] }) {
  const pins = outcome.results.flatMap((result, index): Pin[] => [
    { id: `a${index}`, at: result.answer.at, label: result.answer.name, kind: "answer" },
    { id: `g${index}`, at: guesses[result.clueId] ?? result.answer.at, label: `${index + 1}`, kind: "guess" },
  ]);
  return (
    <div className="where-layout">
      <div className="stack">
        <h2>
          {outcome.total} out of {MAX_TOTAL}
        </h2>
        <ol className="rows">
          {outcome.results.map((result) => (
            <li key={result.clueId}>
              <p className="muted">{clues.find((clue) => clue.id === result.clueId)?.text}</p>
              <p>
                <strong>{result.answer.name}</strong>, {result.metres < 15 ? "spot on" : `you were ${result.metres} m off`}. {result.points} points.
              </p>
            </li>
          ))}
        </ol>
        <p>Five new clues arrive at midnight.</p>
      </div>
      <div className="where-map">
        <CampusMap label="Your guesses and the answers" pins={pins}>
          {outcome.results.map((result) => {
            const guess = guesses[result.clueId];
            return guess && <path key={result.clueId} d={`M${guess.join(" ")}L${result.answer.at.join(" ")}`} strokeWidth={4} className="map-line" />;
          })}
        </CampusMap>
      </div>
    </div>
  );
}

function Game({ round, onDone }: { round: Round; onDone: (outcome: Outcome, guesses: Record<string, Point>) => void }) {
  const { data: me } = useMe();
  const [guesses, setGuesses] = useState(() => readDraft(round.day));
  const [activeId, setActiveId] = useState(round.clues[0]?.id ?? "");
  const submit = useAction(async () => {
    const body = { guesses: round.clues.map((clue) => ({ clueId: clue.id, at: guesses[clue.id] })) };
    onDone(await api<Outcome>("/play/where", { method: "POST", body }), guesses);
  });

  const place = (at: Point) => {
    const next = { ...guesses, [activeId]: at };
    setGuesses(next);
    try {
      sessionStorage.setItem(draftKey(round.day), JSON.stringify(next));
    } catch {
      // The pins stay for this visit.
    }
    const empty = round.clues.find((clue) => !next[clue.id]);
    if (empty) setActiveId(empty.id);
  };
  const pins = round.clues.flatMap((clue, index): Pin[] => {
    const at = guesses[clue.id];
    return at ? [{ id: clue.id, at, label: `Clue ${index + 1}`, kind: "guess" }] : [];
  });
  const isReady = pins.length === round.clues.length;

  return (
    <div className="where-layout">
      <div className="stack">
        <ol className="clues">
          {round.clues.map((clue, index) => (
            <li key={clue.id}>
              <button type="button" className={`clue ${guesses[clue.id] ? "clue-done" : ""}`} aria-pressed={clue.id === activeId} onClick={() => setActiveId(clue.id)}>
                <span className="clue-mark">{index + 1}</span>
                <span>
                  {clue.text}
                  {guesses[clue.id] && <span className="sr-only"> Pin placed.</span>}
                </span>
              </button>
            </li>
          ))}
        </ol>
        {me === null ? (
          <Link to="/login?next=/play/where" className="btn">
            Sign in to check your pins
          </Link>
        ) : (
          <button type="button" className="btn" disabled={!isReady || submit.isBusy} onClick={() => void submit.run()}>
            {isReady ? "Check my pins" : `${round.clues.length - pins.length} left to place`}
          </button>
        )}
        <Failure error={submit.error} />
      </div>
      <div className="where-map">
        <CampusMap label="Campus map without names" pins={pins} selectedId={activeId} onPick={place} />
      </div>
    </div>
  );
}

export default function Where() {
  const { data: round, error, reload } = useApi<Round>("/play/where");
  const [done, setDone] = useState<{ outcome: Outcome; guesses: Record<string, Point> }>();
  const finish = (outcome: Outcome, guesses: Record<string, Point>) => {
    setDone({ outcome, guesses });
    void refresh("/play/where");
    void refresh("/auth/me");
  };
  return (
    <Page title="Where in BIT?" lede="Read a clue, then tap the map where you think it is. Closer pins score more. One round a day.">
      <div className="stack-l">
        {!round && (error ? <Failure error={error} onRetry={reload} /> : <Loading />)}
        {done && round && <Result {...done} clues={round.clues} />}
        {round && !done && round.played !== null && (
          <div className="notice">
            <p>
              You scored {round.played} out of {MAX_TOTAL} today. Five new clues arrive at midnight.
            </p>
          </div>
        )}
        {round && !done && round.played === null && <Game key={round.day} round={round} onDone={finish} />}
        {round && <Board board={round.board} />}
      </div>
    </Page>
  );
}
