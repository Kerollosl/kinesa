import { useEffect, useRef, useState } from "react";
import { Check, Trophy, X } from "lucide-react";
import QuestionView, {
  RevealSheet,
} from "../../components/play/QuestionView.tsx";
import { NameFields } from "../../components/Lobby.tsx";
import { CategoryIcon } from "../../components/Wheel.tsx";
import { categories } from "../../data.ts";
import { loadPrefs } from "../../prefs.ts";
import {
  Finish,
  Intro,
  QuestionTop,
  Stage,
  useHeading,
  useRound,
} from "../Shell.tsx";
import {
  BOARD_LEVELS,
  categoryOf,
  createBoard,
  leaders,
  loadBoard,
  questionAt,
  reduceBoard,
  saveBoard,
  turnsIn,
  turnsPlayed,
  valueOf,
  worth,
  type BoardGame,
} from "./board.ts";
import type { ArcadeProps } from "../host.ts";

export default function QuizBoard(props: ArcadeProps) {
  const { info, onExit } = props;
  const [saved, setSaved] = useState(loadBoard);
  const [game, setGame] = useState<{ round: number; start: BoardGame }>();
  const [names, setNames] = useState(() => [loadPrefs().name, ""]);
  const begin = (start: BoardGame) =>
    setGame({ round: (game?.round ?? 0) + 1, start });
  const fresh = (players: string[]) =>
    begin(createBoard(players, Math.random, props.recent()));
  if (game)
    return (
      <Round
        key={game.round}
        {...props}
        start={game.start}
        onAgain={() => fresh(game.start.names)}
      />
    );
  if (saved)
    return (
      <Intro
        key="saved"
        info={info}
        start="Continue"
        onStart={() => begin(saved)}
        onExit={onExit}
      >
        <p className="arcade-note">
          {saved.names.join(", ")}: {turnsPlayed(saved)} of{" "}
          {turnsIn(saved.names.length)} squares played.
        </p>
        <button className="btn btn-soft" onClick={() => setSaved(null)}>
          New game
        </button>
      </Intro>
    );
  return (
    <Intro
      key="new"
      info={info}
      onStart={() => fresh(names.map((n, i) => n.trim() || `Player ${i + 1}`))}
      onExit={onExit}
    >
      <NameFields names={names} onChange={setNames} />
    </Intro>
  );
}

function Round({
  info,
  start,
  onCorrect,
  onSeen,
  onUnsaved,
  play,
  onExit,
  onAgain,
}: ArcadeProps & { start: BoardGame; onAgain: () => void }) {
  const [game, step] = useRound(reduceBoard, start, (next) => {
    if (!saveBoard(next)) onUnsaved();
    if (next.phase === "question") {
      onSeen(next.squares[next.open!].question);
      play(next.open === next.double ? "unlock" : "lock");
    } else if (next.phase === "reveal") {
      const { right } = next.squares[next.open!];
      if (right) onCorrect(categoryOf(next.open!).id, 1);
      play(right ? "correct" : "wrong");
    } else if (next.phase === "finished") play("finish");
  });
  const sheet = useRef<HTMLDivElement>(null);
  const heading = useHeading(game.phase === "board" && game.turn);
  // A new board is worth coming back to from its first square.
  useEffect(() => {
    if (!saveBoard(start)) onUnsaved();
  }, []);
  if (game.phase === "finished") {
    const first = leaders(game);
    const table = game.names
      .map((name, i) => ({ name, score: game.scores[i] }))
      .sort((a, b) => b.score - a.score);
    return (
      <Finish
        info={info}
        title={first.length > 1 ? "It’s a tie!" : `${first[0]} won!`}
        note={first.length > 1 ? first.join(" and ") : undefined}
        kind="lion"
        onAgain={onAgain}
        onExit={onExit}
      >
        <ol className="results-table" aria-label="Final scores">
          {table.map(({ name, score }, i) => (
            <li
              key={i}
              className={score === table[0].score ? "is-winner" : ""}
              style={{ "--row": i }}
            >
              <span className="results-rank">
                {score === table[0].score ? (
                  <Trophy size={18} aria-hidden="true" />
                ) : (
                  <span aria-hidden="true">{i + 1}</span>
                )}
              </span>
              <span className="results-name">
                <strong>{name}</strong>
              </span>
              <span className="results-score">{score}</span>
            </li>
          ))}
        </ol>
      </Finish>
    );
  }
  const player = game.names[game.turn];
  if (game.open !== null) {
    const { open } = game;
    const question = questionAt(game, open);
    const doubled = open === game.double;
    const revealed = game.phase === "reveal";
    const right = game.squares[open].right;
    const last = turnsPlayed(game) >= turnsIn(game.names.length);
    return (
      <div data-game={info.id}>
        <QuestionView
          question={question}
          category={categoryOf(open)}
          label={
            doubled
              ? `Double! ${valueOf(open)} × 2`
              : `${categoryOf(open).short} for ${valueOf(open)}`
          }
          phase={revealed ? "reveal" : "question"}
          choice={game.choice}
          celebrate={right}
          onAnswer={(choice) => step({ type: "answer", choice })}
          top={
            <QuestionTop onExit={onExit} saved>
              <span className="qv-player is-text">
                <span className="qv-player-name">{player}</span>
              </span>
            </QuestionTop>
          }
          timer={
            <span className="qv-count arcade-score">
              {game.scores[game.turn]}
            </span>
          }
          sheet={
            <RevealSheet
              ref={sheet}
              tone={right ? "good" : "bad"}
              title={right ? "Correct!" : "Not quite"}
              kind="lion"
              badge={
                right && (
                  <span className="sheet-points">+{worth(game, open)}</span>
                )
              }
              question={question}
              action={last ? "See results" : "Back to the board"}
              onAction={() => step({ type: "next" })}
            />
          }
        />
      </div>
    );
  }
  return (
    <Stage info={info} onExit={onExit} saved className="is-board">
      <ul className="board-scores" aria-label="Scores">
        {game.names.map((name, i) => (
          <li key={i} className={i === game.turn ? "is-active" : ""}>
            <span>{name}</span>
            <strong>{game.scores[i]}</strong>
          </li>
        ))}
      </ul>
      <h1 ref={heading} tabIndex={-1} className="board-title">
        {player}, pick a square
      </h1>
      <div className="quiz-board">
        {categories.map((c, row) => (
          <div
            key={c.id}
            className="quiz-row"
            role="group"
            aria-label={c.name}
            style={{ "--cat": c.color, "--cat-ink": c.ink }}
          >
            <span className="quiz-cat">
              <CategoryIcon category={c} size={20} />
              {c.short}
            </span>
            {BOARD_LEVELS.map(([, value], col) => {
              const at = row * BOARD_LEVELS.length + col;
              const { by, right } = game.squares[at];
              return (
                <button
                  key={value}
                  className="quiz-square"
                  disabled={by !== null}
                  onClick={() => step({ type: "open", square: at })}
                  aria-label={
                    by === null
                      ? `${c.name} for ${value}`
                      : `${value}: ${game.names[by]}, ${right ? "right" : "wrong"}`
                  }
                >
                  {by === null ? (
                    value
                  ) : right ? (
                    <Check size={20} strokeWidth={3} aria-hidden="true" />
                  ) : (
                    <X size={20} strokeWidth={3} aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {game.squares[game.double].by === null && (
        <p className="arcade-status">One square hides a double.</p>
      )}
    </Stage>
  );
}
