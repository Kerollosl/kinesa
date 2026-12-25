import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ArrowLeft, Gamepad2, Play, RotateCcw } from "lucide-react";
import Companion from "../components/Companion.tsx";
import { InterlaceRing } from "../components/Ornaments.tsx";
import { PlayTop } from "../components/play/Parts.tsx";
import { ReviewMissed } from "../components/play/Results.tsx";
import { bestLabel, dyeOf } from "./ArcadeHome.tsx";
import type { ArcadeInfo } from "./games.ts";
import type { CompanionKind, Question } from "../types.ts";

// Runs a pure reducer and reports each real change once, for sounds and XP.
// A tap that changes nothing (a double tap, say) reports nothing.
export function useRound<S, A>(
  reduce: (state: S, action: A) => S,
  start: S | (() => S),
  onStep?: (next: S, before: S) => void,
) {
  const [state, setState] = useState(start);
  const latest = useRef(state);
  const step = (action: A) => {
    const before = latest.current;
    const next = reduce(before, action);
    if (next === before) return;
    latest.current = next;
    setState(next);
    onStep?.(next, before);
  };
  const restart = (next: S) => {
    latest.current = next;
    setState(next);
  };
  return [state, step, restart] as const;
}

// Moves focus to a screen's heading when `key` changes.
export function useHeading(key: unknown) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [key]);
  return ref;
}

// The purple field with its top row, for every arcade screen but questions.
export function Stage({
  info,
  onExit,
  top,
  saved = false,
  className = "",
  children,
}: {
  info: ArcadeInfo;
  onExit: () => void;
  top?: ReactNode;
  saved?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`arcade-play ${className}`}
      style={dyeOf(info)}
      data-game={info.id}
    >
      <PlayTop onExit={onExit} saved={saved}>
        {top ?? <span className="round-tag">{info.name}</span>}
      </PlayTop>
      {children}
    </section>
  );
}

// The back button and count above a question.
export const QuestionTop = ({
  onExit,
  saved = false,
  children,
}: {
  onExit: () => void;
  saved?: boolean;
  children: ReactNode;
}) => (
  <>
    <button
      className="icon-btn"
      onClick={onExit}
      aria-label="Leave game"
      title={saved ? "Leave game (it’s saved)" : "Leave game"}
    >
      <ArrowLeft size={24} />
    </button>
    {children}
  </>
);

// What the game is, in one line, and one button.
export function Intro({
  info,
  best = 0,
  onStart,
  onExit,
  start = "Start",
  children,
}: {
  info: ArcadeInfo;
  best?: number;
  onStart: () => void;
  onExit: () => void;
  start?: string;
  children?: ReactNode;
}) {
  const heading = useHeading("intro");
  const Icon = info.icon;
  return (
    <Stage info={info} onExit={onExit} top={<span />} className="is-intro">
      <div className="arcade-hero">
        <span className="arcade-emblem" aria-hidden="true">
          <Icon size={44} />
        </span>
        <h1 ref={heading} tabIndex={-1}>
          {info.name}
        </h1>
        <p>{info.rule}</p>
        {best > 0 && <p className="arcade-best">{bestLabel(info.id, best)}</p>}
      </div>
      {children}
      <div className="play-actions">
        <button className="btn btn-go btn-xl btn-block" onClick={onStart}>
          <Play size={22} fill="currentColor" aria-hidden="true" /> {start}
        </button>
      </div>
    </Stage>
  );
}

// The end of a round: one headline, one line, and play again.
export function Finish({
  info,
  title,
  note,
  isBest = false,
  happy = true,
  kind = "lion",
  missed = [],
  onAgain,
  onExit,
  children,
}: {
  info: ArcadeInfo;
  title: string;
  note?: string;
  isBest?: boolean;
  happy?: boolean;
  kind?: CompanionKind;
  missed?: Question[];
  onAgain: () => void;
  onExit: () => void;
  children?: ReactNode;
}) {
  const heading = useHeading("finish");
  return (
    <section
      className="results arcade-finish"
      style={dyeOf(info)}
      aria-labelledby="finish-title"
      data-game={info.id}
    >
      <div className="results-hero">
        <span className="results-art" aria-hidden="true">
          <svg viewBox="0 0 320 320">
            <InterlaceRing radius={146} width={14} crossings={24} />
          </svg>
          <Companion kind={kind} act={happy ? "win" : "cheer"} />
        </span>
        <h1 id="finish-title" ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {note && <p className="results-sub">{note}</p>}
        {isBest && <p className="arcade-best">New best!</p>}
      </div>
      {children}
      <ReviewMissed missed={missed} />
      <div className="play-actions results-actions">
        <button className="btn btn-go btn-xl" onClick={onAgain}>
          <RotateCcw size={22} aria-hidden="true" /> Play again
        </button>
        <button className="btn btn-soft" onClick={onExit}>
          <Gamepad2 size={20} aria-hidden="true" /> Arcade
        </button>
      </div>
    </section>
  );
}
