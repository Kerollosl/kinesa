import { useEffect, useRef, useState } from "react";
import { Delete, Lightbulb } from "lucide-react";
import { RevealSheet } from "../../components/play/QuestionView.tsx";
import { Finish, Intro, Stage, useHeading, useRound } from "../Shell.tsx";
import {
  EMOJI_ROUND,
  createEmoji,
  reduceEmoji,
  type EmojiPuzzle,
} from "./emoji.ts";
import type { ArcadeProps } from "../host.ts";
import type { Question } from "../../types.ts";

const asQuestion = (p: EmojiPuzzle): Question => ({
  id: p.id,
  category: p.category,
  difficulty: "medium",
  text: p.emoji,
  answers: [p.answer],
  correct: 0,
  explanation: p.explanation,
  source: p.source,
});

export default function EmojiGuess(props: ArcadeProps) {
  const [round, setRound] = useState(0);
  const seen = useRef<string[]>([]);
  const start = () => setRound((n) => n + 1);
  if (!round)
    return (
      <Intro
        info={props.info}
        best={props.best}
        onStart={start}
        onExit={props.onExit}
      />
    );
  return <Round key={round} {...props} seen={seen.current} onAgain={start} />;
}

function Round({
  info,
  paused,
  onCorrect,
  onBest,
  play,
  onExit,
  onAgain,
  seen,
}: ArcadeProps & { seen: string[]; onAgain: () => void }) {
  const [isBest, setIsBest] = useState(false);
  const [game, step] = useRound(
    reduceEmoji,
    () => createEmoji(Math.random, seen),
    (next, before) => {
      if (next.phase === "finished") {
        setIsBest(onBest(next.solved));
        play("finish");
      } else if (next.phase === "solved" && before.phase === "play") {
        onCorrect(next.puzzles[next.index].category, next.streak);
        play(next.streak >= 3 ? "streak" : "correct");
      } else if (next.wrong && !before.wrong) play("wrong");
      else if (next.phase === "play" && next.boxes !== before.boxes)
        play("lock");
    },
  );
  const puzzle = game.puzzles[game.index];
  const bank = game.banks[game.index];
  const playing = game.phase === "play";
  const heading = useHeading(game.index);
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    seen.push(puzzle.id);
  }, [puzzle.id]);
  // Letters and Backspace from a keyboard.
  const act = useRef(step);
  act.current = step;
  useEffect(() => {
    if (!playing || paused) return;
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "Backspace") act.current({ type: "back" });
      else if (/^[a-z]$/i.test(e.key))
        act.current({ type: "letter", letter: e.key.toUpperCase() });
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [playing, paused]);

  if (game.phase === "finished")
    return (
      <Finish
        info={info}
        title={`${game.solved} of ${EMOJI_ROUND}`}
        note={
          game.solved === EMOJI_ROUND
            ? "You solved them all!"
            : "Puzzles solved"
        }
        isBest={isBest}
        happy={game.solved >= 3}
        kind="human"
        missed={game.missed.map(asQuestion)}
        onAgain={onAgain}
        onExit={onExit}
      />
    );
  let box = -1;
  return (
    <Stage
      info={info}
      onExit={onExit}
      top={
        <span className="round-tag">
          {game.index + 1} of {EMOJI_ROUND}
        </span>
      }
    >
      <div className="emoji-card">
        <h1 ref={heading} tabIndex={-1}>
          <span className="sr-only">What do these emojis show? </span>
          {puzzle.emoji}
        </h1>
        <p>{puzzle.kind}</p>
      </div>
      <div
        className={`letter-boxes ${game.wrong ? "is-wrong" : ""} ${playing ? "" : "is-done"}`}
        role="group"
        aria-label={`Answer, ${puzzle.answer
          .split(" ")
          .map((w) => w.replace(/[^A-Z]/g, "").length)
          .join(" and ")} letters`}
      >
        {puzzle.answer.split(" ").map((word, w) => (
          <span className="letter-word" key={w}>
            {[...word].map((letter, i) => {
              if (!/[A-Z]/.test(letter))
                return (
                  <span key={i} className="letter-mark" aria-hidden="true">
                    {letter}
                  </span>
                );
              const at = ++box;
              const tile = game.boxes[at];
              const shown = playing
                ? tile === null
                  ? ""
                  : bank[tile]
                : letter;
              const locked = game.locked.includes(at);
              return (
                <button
                  key={i}
                  className={`letter-box ${shown ? "is-full" : ""} ${locked ? "is-locked" : ""}`}
                  disabled={!playing || tile === null || locked}
                  onClick={() => step({ type: "box", box: at })}
                  aria-label={
                    shown
                      ? `Letter ${at + 1}, ${shown}${locked ? ", from a hint" : playing ? ". Take back" : ""}`
                      : `Letter ${at + 1}, empty`
                  }
                >
                  {shown}
                </button>
              );
            })}
          </span>
        ))}
      </div>
      {playing ? (
        <>
          <p className="arcade-status" role="status">
            {game.wrong && "Not quite. Tap a letter to take it back."}
          </p>
          <div className="tile-bank" role="group" aria-label="Letters">
            {bank.map((letter, i) => (
              <button
                key={i}
                className="tile"
                disabled={game.boxes.includes(i)}
                onClick={() => step({ type: "tile", tile: i })}
              >
                {letter}
              </button>
            ))}
          </div>
          <div className="arcade-tools">
            <button
              className="tool-btn"
              disabled={!game.hints}
              onClick={() => step({ type: "hint" })}
            >
              <Lightbulb size={20} aria-hidden="true" /> Hint ({game.hints})
            </button>
            <button className="tool-btn" onClick={() => step({ type: "show" })}>
              Show answer
            </button>
            <button
              className="tool-btn"
              onClick={() => step({ type: "back" })}
              aria-label="Delete last letter"
            >
              <Delete size={22} aria-hidden="true" />
            </button>
          </div>
        </>
      ) : (
        <RevealSheet
          ref={sheet}
          tone={game.phase === "solved" ? "good" : "bad"}
          title={game.phase === "solved" ? "Correct!" : "Here it is"}
          kind="human"
          question={puzzle}
          action={game.index + 1 < EMOJI_ROUND ? "Next" : "See results"}
          onAction={() => step({ type: "next" })}
        />
      )}
    </Stage>
  );
}
