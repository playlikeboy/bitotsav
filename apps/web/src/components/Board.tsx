import type { BoardRow, BoardSpan, GameBoard, GameBoardId } from "@bitotsav/shared";
import { type CSSProperties, useState } from "react";
import { Link } from "react-router";
import { BOARD_WORDS, boardPath, ordinal, shareOf } from "../lib/boards.ts";
import { useApi, useRefreshEvery } from "../lib/store.ts";
import { Choices, Empty, Failure, Loading } from "./parts.tsx";
import { ShownNote } from "./ShownChoice.tsx";
import "../styles/boards.css";

const UPDATE_MS = 20_000;
const PODIUM = 3;
/** Under a game, so the page does not turn into one long list. */
const PANEL_ROWS = 10;
const SPANS = [
  { value: "today", label: "Today" },
  { value: "fest", label: "Whole fest" },
] as const satisfies readonly { value: BoardSpan; label: string }[];

export const SpanChoice = ({ span, onChange }: { span: BoardSpan; onChange: (span: BoardSpan) => void }) => (
  <Choices label="Count" options={SPANS} value={span} onChange={onChange} />
);

interface RowProps {
  row: BoardRow;
  index: number;
  leader: BoardRow | undefined;
  unit: (score: number) => string;
}

function Row({ row, index, leader, unit }: RowProps) {
  const style = { "--share": shareOf(row, leader), "--order": index } as CSSProperties;
  return (
    <li className={`board-row ${row.isYou ? "board-you on-haldi" : ""}`} data-podium={row.place <= PODIUM ? row.place : undefined} style={style}>
      <span className="board-place">{row.place}</span>
      <span className="board-who">
        <span className="board-line">
          <bdi className="board-name">{row.name}</bdi>
          {row.isYou && <span className="board-mark">you</span>}
        </span>
        {row.detail && <bdi className="board-detail">{row.detail}</bdi>}
      </span>
      <span className="board-score">
        <span>
          <strong>{row.score.toLocaleString("en-IN")}</strong> {unit(row.score)}
        </span>
        {row.best !== null && row.best > 0 && <span className="board-detail">best {row.best} taps</span>}
      </span>
      <span className="board-bar" aria-hidden="true">
        <span />
      </span>
    </li>
  );
}

/** The players of one game, best first, with your own row at the end when you are further down. `limit` marks a board on the game's own page. */
export function PlayerBoard({ game, span, limit }: { game: GameBoardId; span: BoardSpan; limit?: number }) {
  const path = boardPath(game, span);
  const { data, error, reload } = useApi<GameBoard>(path);
  useRefreshEvery(path, UPDATE_MS);
  if (!data) return error ? <Failure error={error} onRetry={reload} /> : <Loading what="Counting the scores" />;
  const { label, unit, playAt } = BOARD_WORDS[game];
  if (!data.rows.length) {
    return (
      <Empty species="peacock">
        <p>{span === "today" ? "Nobody has scored today. The top of this board is free." : "Nobody has scored yet. The top of this board is free."}</p>
        {limit === undefined && <Link to={playAt}>{game === "all" ? "Pick a game" : `Play ${label}`}</Link>}
      </Empty>
    );
  }
  const rows = data.rows.slice(0, limit);
  const [leader] = rows;
  const isBelow = data.you !== null && !rows.some((row) => row.isYou);
  return (
    <div className="stack">
      <ol className="board">
        {rows.map((row, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows carry no id on purpose, and two people can share a name and score
          <Row key={index} row={row} index={index} leader={leader} unit={unit} />
        ))}
      </ol>
      {isBelow && data.you && (
        <ol className="board board-below" aria-label="Your place">
          <Row row={data.you} index={0} leader={leader} unit={unit} />
        </ol>
      )}
      <p className="muted" role="status">
        {data.you && `You are ${ordinal(data.you.place)} of ${data.players}. `}
        {!data.you && `${data.players} ${data.players === 1 ? "person has" : "people have"} scored. `}
        {data.players > rows.length && `The top ${rows.length} are shown.`}
      </p>
    </div>
  );
}

/** A board under its own game, with the choice of how you appear on it. */
export function GamePanel({ game, firstSpan = "fest" }: { game: GameBoardId; firstSpan?: BoardSpan }) {
  const [span, setSpan] = useState(firstSpan);
  const { heading, rule, hasToday } = BOARD_WORDS[game];
  return (
    <section className="stack game-panel" id="board">
      <h2>{heading}</h2>
      <p>{rule}</p>
      <ShownNote />
      {hasToday && <SpanChoice span={span} onChange={setSpan} />}
      <PlayerBoard game={game} span={span} limit={PANEL_ROWS} />
      <p>
        <Link to={`/leaderboard?board=${game}`}>See the whole board and the other games</Link>
      </p>
    </section>
  );
}
