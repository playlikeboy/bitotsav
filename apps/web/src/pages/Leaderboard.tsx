import { BOARD_SPANS, type BoardSpan, GAME_BOARDS, type GameBoardId } from "@bitotsav/shared";
import { Link, useSearchParams } from "react-router";
import { PlayerBoard, SpanChoice } from "../components/Board.tsx";
import { Page } from "../components/parts.tsx";
import { ShownNote } from "../components/ShownChoice.tsx";
import { SquadBoard } from "../components/SquadBoard.tsx";
import { BOARD_WORDS } from "../lib/boards.ts";

type BoardId = "squads" | GameBoardId;

const TABS: readonly { id: BoardId; label: string }[] = [{ id: "squads", label: "Squads" }, ...GAME_BOARDS.map((id) => ({ id, label: BOARD_WORDS[id].label }))];
const SQUAD_RULE = "Squads score in formal and informal events. Flagship winners take the prize instead of points.";

const linkTo = (id: BoardId) => (id === "squads" ? "/leaderboard" : `/leaderboard?board=${id}`);

function GameTab({ game, span, onSpan }: { game: GameBoardId; span: BoardSpan; onSpan: (span: BoardSpan) => void }) {
  const { hasToday } = BOARD_WORDS[game];
  return (
    <div className="stack">
      <ShownNote />
      {hasToday && <SpanChoice span={span} onChange={onSpan} />}
      <PlayerBoard game={game} span={hasToday ? span : "fest"} />
    </div>
  );
}

/** The board and its span live in the address, so a link opens the same board for a friend. */
export default function Leaderboard() {
  const [params, setParams] = useSearchParams();
  const board = TABS.find(({ id }) => id === params.get("board"))?.id ?? "squads";
  const span = BOARD_SPANS.find((known) => known === params.get("span")) ?? "fest";
  const setSpan = (next: BoardSpan) => setParams({ board, ...(next === "today" && { span: next }) }, { replace: true, preventScrollReset: true });

  return (
    <Page title="Leaderboard" lede={board === "squads" ? SQUAD_RULE : BOARD_WORDS[board].rule}>
      <div className="stack-l">
        <nav className="choices" aria-label="Boards">
          {TABS.map(({ id, label }) => (
            <Link key={id} to={linkTo(id)} replace preventScrollReset className="choice board-tab" aria-current={id === board ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        {board === "squads" ? <SquadBoard /> : <GameTab key={board} game={board} span={span} onSpan={setSpan} />}
      </div>
    </Page>
  );
}
