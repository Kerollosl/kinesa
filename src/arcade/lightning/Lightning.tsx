import { useEffect, useRef, useState } from "react";
import QuestionView from "../../components/play/QuestionView.tsx";
import { categories } from "../../data.ts";
import { Finish, Intro, QuestionTop, useRound } from "../Shell.tsx";
import {
  LIGHTNING_MS,
  LIGHTNING_PENALTY_MS,
  createLightning,
  reduceLightning,
} from "./lightning.ts";
import type { ArcadeProps } from "../host.ts";

// How long the right answer stays up before the next question.
const RIGHT_MS = 450;
const WRONG_MS = 1500;

export default function Lightning(props: ArcadeProps) {
  const [round, setRound] = useState(0);
  const start = () => {
    props.play("start");
    setRound((n) => n + 1);
  };
  if (!round)
    return (
      <Intro
        info={props.info}
        best={props.best}
        onStart={start}
        onExit={props.onExit}
      />
    );
  return <Round key={round} {...props} onAgain={start} />;
}

function Round({
  info,
  paused,
  onCorrect,
  onBest,
  play,
  recent,
  onSeen,
  onExit,
  onAgain,
}: ArcadeProps & { onAgain: () => void }) {
  const [isBest, setIsBest] = useState(false);
  const [game, step] = useRound(
    reduceLightning,
    () => createLightning(Math.random, recent()),
    (next, before) => {
      if (next.phase === "finished") {
        setIsBest(onBest(next.score));
        play("finish");
      } else if (next.phase === "reveal") {
        const right = next.score > before.score;
        if (right) onCorrect(next.deck[next.index].category, next.streak);
        play(right ? (next.streak >= 3 ? "streak" : "correct") : "wrong");
      } else if (
        next.left <= 3000 &&
        Math.ceil(next.left / 1000) < Math.ceil(before.left / 1000)
      )
        play("tick");
    },
  );
  const question = game.deck[game.index];
  const open = game.phase === "question";
  const right = game.choice === question.correct;
  const act = useRef(step);
  act.current = step;
  useEffect(() => {
    onSeen(question.id);
  }, [question.id]);
  // The clock runs only while a question is open and on screen.
  useEffect(() => {
    if (!open || paused) return;
    let since = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      act.current({ type: "tick", ms: now - since });
      since = now;
    }, 100);
    return () => clearInterval(timer);
  }, [open, paused, game.index]);
  useEffect(() => {
    if (game.phase !== "reveal") return;
    const timer = setTimeout(
      () => act.current({ type: "next" }),
      right ? RIGHT_MS : WRONG_MS,
    );
    return () => clearTimeout(timer);
  }, [game.phase, game.index]);

  if (game.phase === "finished")
    return (
      <Finish
        info={info}
        title={`${game.score} right`}
        note={`In ${LIGHTNING_MS / 1000} seconds`}
        isBest={isBest}
        happy={game.score > 0}
        kind="eagle"
        missed={game.missed}
        onAgain={onAgain}
        onExit={onExit}
      />
    );
  const seconds = Math.ceil(game.left / 1000);
  return (
    <div className="lightning" data-game={info.id}>
      <span className="sr-only" role="status">
        {game.phase === "reveal" &&
          (right
            ? "Right"
            : `Wrong, minus ${LIGHTNING_PENALTY_MS / 1000} seconds. ${question.answers[question.correct]}`)}
      </span>
      <QuestionView
        question={question}
        category={categories.find((c) => c.id === question.category)!}
        phase={game.phase}
        choice={game.choice}
        onAnswer={(choice) => step({ type: "answer", choice })}
        top={
          <QuestionTop onExit={onExit}>
            <span className="qv-count">
              {game.score} <small>right</small>
            </span>
          </QuestionTop>
        }
        timer={
          <span
            className={`timer ${seconds <= 10 ? "is-urgent" : ""}`}
            role="timer"
            aria-label={`${seconds} seconds left`}
          >
            {game.phase === "reveal" && !right && (
              <span className="lightning-cost" aria-hidden="true">
                −{LIGHTNING_PENALTY_MS / 1000}s
              </span>
            )}
            <span className="timer-number" aria-hidden="true">
              {seconds}
            </span>
            <span className="timer-bar" aria-hidden="true">
              <i
                style={{
                  animation: "none",
                  transform: `scaleX(${game.left / LIGHTNING_MS})`,
                }}
              />
            </span>
          </span>
        }
      />
    </div>
  );
}
