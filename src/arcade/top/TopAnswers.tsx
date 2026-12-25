import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  EyeOff,
  Trophy,
  Undo2,
  X,
} from "lucide-react";
import { Finish, Intro, Stage, useHeading, useRound } from "../Shell.tsx";
import {
  TOP_ROUNDS,
  TOP_STRIKES,
  createTop,
  potOf,
  reduceTop,
  startingTeam,
} from "./top.ts";
import type { ArcadeProps } from "../host.ts";

export default function TopAnswers(props: ArcadeProps) {
  const [round, setRound] = useState(0);
  const [names, setNames] = useState(["", ""]);
  const seen = useRef<string[]>([]);
  const start = () => setRound((n) => n + 1);
  if (!round)
    return (
      <Intro info={props.info} onStart={start} onExit={props.onExit}>
        <ol className="lobby-list">
          {names.map((name, i) => (
            <li key={i} className="lobby-row">
              <span className="lobby-num" aria-hidden="true">
                {i + 1}
              </span>
              <input
                value={name}
                placeholder={`Team ${i + 1}`}
                aria-label={`Team ${i + 1} name`}
                maxLength={20}
                autoComplete="off"
                autoCapitalize="words"
                spellCheck={false}
                onChange={(e) =>
                  setNames((all) =>
                    all.map((v, j) => (j === i ? e.target.value : v)),
                  )
                }
              />
            </li>
          ))}
        </ol>
      </Intro>
    );
  return (
    <Round
      key={round}
      {...props}
      teams={[names[0].trim() || "Team 1", names[1].trim() || "Team 2"]}
      seen={seen.current}
      onAgain={start}
    />
  );
}

function Round({
  info,
  teams,
  seen,
  play,
  onExit,
  onAgain,
}: ArcadeProps & {
  teams: [string, string];
  seen: string[];
  onAgain: () => void;
}) {
  const [game, step] = useRound(
    reduceTop,
    () => createTop(teams, Math.random, seen),
    (next, before) => {
      if (next.phase === "finished") play("finish");
      else if (next.found.length > before.found.length) play("correct");
      else if (next.strikes > before.strikes) play("wrong");
      else if (next.phase === "reveal" && before.phase === "steal")
        play("wrong");
    },
  );
  const heading = useHeading(`${game.round} ${game.phase}`);
  const list = game.lists[game.round];
  useEffect(() => {
    seen.push(list.id);
  }, [list.id, seen]);
  const team = startingTeam(game);
  if (game.phase === "finished") {
    const [a, b] = game.scores;
    const tie = a === b;
    const order = b > a ? [1, 0] : [0, 1];
    return (
      <Finish
        info={info}
        title={tie ? "It’s a tie!" : `${teams[order[0]]} won!`}
        kind="ox"
        onAgain={onAgain}
        onExit={onExit}
      >
        <ol className="results-table" aria-label="Final scores">
          {order.map((i, row) => (
            <li
              key={i}
              className={tie || !row ? "is-winner" : ""}
              style={{ "--row": row }}
            >
              <span className="results-rank">
                {tie || !row ? (
                  <Trophy size={18} aria-hidden="true" />
                ) : (
                  <span aria-hidden="true">2</span>
                )}
              </span>
              <span className="results-name">
                <strong>{teams[i]}</strong>
              </span>
              <span className="results-score">{game.scores[i]}</span>
            </li>
          ))}
        </ol>
      </Finish>
    );
  }
  const top = (
    <span className="round-tag">
      Round {game.round + 1} of {TOP_ROUNDS}
    </span>
  );
  const scores = (
    <ul className="board-scores" aria-label="Scores">
      {teams.map((name, i) => (
        <li key={i} className={i === team ? "is-active" : ""}>
          <span>{name}</span>
          <strong>{game.scores[i]}</strong>
        </li>
      ))}
    </ul>
  );
  if (game.phase === "ready")
    return (
      <Stage info={info} onExit={onExit} top={top} className="is-ready">
        {scores}
        <div className="arcade-hero">
          <span className="arcade-emblem" aria-hidden="true">
            <EyeOff size={44} />
          </span>
          <h1 ref={heading} tabIndex={-1}>
            {teams[team]} answers
          </h1>
          <p>
            Give the phone to a reader. They read the question aloud, tap each
            answer they hear, and keep the list hidden.
          </p>
        </div>
        <div className="play-actions">
          <button
            className="btn btn-go btn-xl btn-block"
            onClick={() => step({ type: "begin" })}
          >
            I’m the reader <ArrowRight size={22} aria-hidden="true" />
          </button>
        </div>
      </Stage>
    );
  if (game.phase === "reveal") {
    const { team: winner, points, stolen } = game.won!;
    const line = points
      ? `${teams[winner]} ${stolen ? "steals" : "scores"} ${points}`
      : "No points this round";
    return (
      <Stage info={info} onExit={onExit} top={top} className="is-top">
        {scores}
        <h1 ref={heading} tabIndex={-1} className="board-title">
          {line}
        </h1>
        <p className="arcade-status">Show everyone the full list.</p>
        <div className="top-card">
          <h2>{list.prompt}</h2>
          <ul className="top-list is-open">
            {list.answers.map((a, i) => (
              <li
                key={a.text}
                className={game.found.includes(i) ? "is-found" : ""}
              >
                {a.text}
                {game.found.includes(i) && (
                  <>
                    <span className="sr-only">, found</span>
                    <Check size={18} strokeWidth={3} aria-hidden="true" />
                  </>
                )}
              </li>
            ))}
          </ul>
          <p className="sheet-source">
            <BookOpen size={14} aria-hidden="true" />
            <span className="sr-only">Source: </span>
            {list.source}
          </p>
        </div>
        <div className="play-actions">
          <button
            className="btn btn-go btn-xl btn-block"
            onClick={() => step({ type: "next" })}
          >
            {game.round + 1 < TOP_ROUNDS ? "Next round" : "See results"}
            <ArrowRight size={22} aria-hidden="true" />
          </button>
          {game.before && (
            <button
              className="tool-btn is-center"
              onClick={() => step({ type: "undo" })}
            >
              <Undo2 size={20} aria-hidden="true" /> Undo last tap
            </button>
          )}
        </div>
      </Stage>
    );
  }
  const stealing = game.phase === "steal";
  return (
    <Stage info={info} onExit={onExit} top={top} className="is-top">
      <p className={`top-turn ${stealing ? "is-steal" : ""}`} role="status">
        {stealing
          ? `${teams[1 - team]} can steal ${potOf(game)}. One try!`
          : `${teams[team]} answers. ${potOf(game)} points so far.`}
      </p>
      <div className="top-card">
        <h1 ref={heading} tabIndex={-1}>
          {list.prompt}
        </h1>
        <ul className="top-list" aria-label="Answers, for the reader only">
          {list.answers.map((a, i) => {
            const found = game.found.includes(i);
            return (
              <li key={a.text}>
                <button
                  className={found ? "is-found" : ""}
                  aria-pressed={found}
                  disabled={found}
                  onClick={() => step({ type: "found", answer: i })}
                >
                  <span>
                    {a.text}
                    {a.also && <small>or {a.also}</small>}
                  </span>
                  {found && (
                    <Check size={18} strokeWidth={3} aria-hidden="true" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="play-actions top-actions">
        <span
          className="strikes"
          role="img"
          aria-label={`${game.strikes} of ${TOP_STRIKES} strikes`}
        >
          {Array.from({ length: TOP_STRIKES }, (_, i) => (
            <X
              key={i}
              size={26}
              strokeWidth={4}
              className={i < game.strikes ? "is-on" : ""}
              aria-hidden="true"
            />
          ))}
        </span>
        <button
          className="tool-btn"
          disabled={!game.before}
          onClick={() => step({ type: "undo" })}
        >
          <Undo2 size={20} aria-hidden="true" /> Undo
        </button>
        <button
          className="btn btn-soft btn-block"
          onClick={() => step({ type: "miss" })}
        >
          <X size={22} strokeWidth={3} aria-hidden="true" /> Not on the list
        </button>
      </div>
    </Stage>
  );
}
