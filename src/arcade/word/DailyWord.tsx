import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CornerDownLeft,
  Delete,
  Lightbulb,
  Share2,
} from "lucide-react";
import { APP_NAME } from "../../appInfo.ts";
import { Stage, useHeading, useRound } from "../Shell.tsx";
import {
  WORD_TRIES,
  letterMarks,
  loadWord,
  markGuess,
  reduceWord,
  saveWord,
  shareGrid,
  type Mark,
} from "./word.ts";
import type { ArcadeProps } from "../host.ts";

const KEYS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
const SAID: Record<Mark, string> = {
  hit: "right place",
  near: "in the word",
  miss: "not in the word",
};

// Today's word goes straight to the board: nothing to choose first.
export default function DailyWord({
  info,
  paused,
  onCorrect,
  onBest,
  onToast,
  onUnsaved,
  play,
  onExit,
}: ArcadeProps) {
  const [resumed] = useState(loadWord);
  const [game, step] = useRound(reduceWord, resumed, (next, before) => {
    if (next.draft === before.draft || next.guesses !== before.guesses) {
      if (!saveWord(next)) onUnsaved();
    }
    if (next.phase === before.phase) return play("lock");
    if (next.phase === "won") {
      onCorrect(next.answer.category, 1);
      onBest(next.streak);
    }
    play(next.phase === "won" ? "finish" : "wrong");
  });
  const heading = useHeading("word");
  const end = useRef<HTMLDivElement>(null);
  const { word, clue, source } = game.answer;
  const playing = game.phase === "play";
  const known = letterMarks(game.guesses, word);
  const full = game.draft.length === word.length;
  const act = useRef(step);
  act.current = step;
  useEffect(() => {
    if (!playing) {
      end.current?.focus({ preventScroll: true });
      if (resumed.phase === "play")
        end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    }
  }, [playing]);
  useEffect(() => {
    if (!playing || paused) return;
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const on = e.target instanceof HTMLElement && e.target.closest("button");
      if (e.key === "Enter") {
        // Enter still presses the clue and back buttons.
        if (on && !on.classList.contains("key")) return;
        act.current({ type: "enter" });
      } else if (e.key === "Backspace") act.current({ type: "back" });
      else if (/^[a-z]$/i.test(e.key))
        act.current({ type: "letter", letter: e.key.toUpperCase() });
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [playing, paused]);
  const share = async () => {
    const text = shareGrid(game, APP_NAME);
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        onToast("Result copied");
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError"))
        onToast("Sharing isn’t available here.");
    }
  };
  const rows = Array.from({ length: WORD_TRIES }, (_, row) => {
    const guess = game.guesses[row];
    const current = playing && row === game.guesses.length;
    const letters = (guess ?? (current ? game.draft : "")).padEnd(word.length);
    const marks = guess ? markGuess(guess, word) : null;
    return { guess, current, letters, marks };
  });
  const lastMarks = rows[game.guesses.length - 1];
  return (
    <Stage
      info={info}
      onExit={onExit}
      saved
      className="is-word"
      top={<span className="round-tag">{word.length} letters</span>}
    >
      <h1 ref={heading} tabIndex={-1} className="word-title">
        Daily Word
      </h1>
      <p className="arcade-status">
        {game.clue && playing
          ? `Clue: ${clue}`
          : playing
            ? "Green: right place. Yellow: in the word."
            : ""}
      </p>
      <span className="sr-only" role="status">
        {lastMarks?.marks &&
          `Try ${game.guesses.length}: ${lastMarks.marks
            .map((mark, i) => `${lastMarks.letters[i]} ${SAID[mark]}`)
            .join(", ")}`}
      </span>
      <ol
        className="word-grid"
        style={{ "--letters": word.length }}
        aria-label="Your tries"
      >
        {rows.map(({ guess, current, letters, marks }, row) => (
          <li key={row} className={current ? "is-current" : ""}>
            <span className="sr-only">
              {guess
                ? [...guess]
                    .map((letter, i) => `${letter} ${SAID[marks![i]]}`)
                    .join(", ")
                : current && game.draft
                  ? [...game.draft].join(" ")
                  : "Empty"}
            </span>
            {[...letters].map((letter, i) => (
              <span
                key={i}
                className={`word-cell ${marks ? `is-${marks[i]}` : letter.trim() ? "is-typed" : ""}`}
                style={{ "--i": i }}
                aria-hidden="true"
              >
                {letter.trim()}
              </span>
            ))}
          </li>
        ))}
      </ol>
      {playing ? (
        <>
          <div className="arcade-tools">
            <button
              className="tool-btn"
              disabled={game.clue}
              onClick={() => step({ type: "clue" })}
            >
              <Lightbulb size={20} aria-hidden="true" /> Clue
            </button>
          </div>
          <div className="keyboard" role="group" aria-label="Keyboard">
            {KEYS.map((row, r) => (
              <div className="key-row" key={row}>
                {r === 2 && (
                  <button
                    className="key is-wide"
                    onClick={() => step({ type: "back" })}
                    aria-label="Delete"
                  >
                    <Delete size={22} aria-hidden="true" />
                  </button>
                )}
                {[...row].map((letter) => (
                  <button
                    key={letter}
                    className={`key ${known[letter] ? `is-${known[letter]}` : ""}`}
                    onClick={() => step({ type: "letter", letter })}
                    aria-label={
                      known[letter]
                        ? `${letter}, ${SAID[known[letter]]}`
                        : letter
                    }
                  >
                    {letter}
                  </button>
                ))}
                {r === 2 && (
                  <button
                    className="key is-wide is-enter"
                    disabled={!full}
                    onClick={() => step({ type: "enter" })}
                    aria-label="Enter"
                  >
                    <CornerDownLeft size={22} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      ) : (
        <div
          className={`sheet is-${game.phase === "won" ? "good" : "bad"}`}
          ref={end}
          tabIndex={-1}
        >
          <div className="sheet-head">
            <div className="sheet-title">
              <h2>
                {game.phase === "won"
                  ? `Solved in ${game.guesses.length}!`
                  : `It was ${word}`}
              </h2>
              <p>
                {game.phase === "won" && game.streak > 1
                  ? `${game.streak} days in a row. `
                  : ""}
                A new word comes tomorrow.
              </p>
            </div>
          </div>
          <div className="sheet-fact">
            <p>
              <strong>{word}:</strong> {clue}
            </p>
            <p className="sheet-source">
              <BookOpen size={14} aria-hidden="true" />
              <span className="sr-only">Source: </span>
              {source}
            </p>
          </div>
          <button className="btn btn-go btn-block" onClick={share}>
            <Share2 size={20} aria-hidden="true" /> Share result
          </button>
        </div>
      )}
    </Stage>
  );
}
