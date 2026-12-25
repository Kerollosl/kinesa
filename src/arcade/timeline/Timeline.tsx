import { Fragment, useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { ArrowRight, Check, GripVertical, Heart, Plus, X } from "lucide-react";
import { Finish, Intro, Stage, useRound } from "../Shell.tsx";
import {
  TIMELINE_LIVES,
  TIMELINE_PLACES,
  createTimeline,
  reduceTimeline,
  type TimelineEvent,
} from "./timeline.ts";
import type { ArcadeProps } from "../host.ts";

// How far a press must move before it is a drag.
const SLOP = 6;
// Dragging this close to an edge scrolls the line.
const EDGE = 90;

export default function Timeline(props: ArcadeProps) {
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

const dated = (event: TimelineEvent) => event.when ?? event.source;

function Round({
  info,
  onCorrect,
  onBest,
  play,
  onExit,
  onAgain,
  seen,
}: ArcadeProps & { seen: string[]; onAgain: () => void }) {
  const [isBest, setIsBest] = useState(false);
  // The finished line stays up until the player moves on.
  const [closed, setClosed] = useState(false);
  const [game, step] = useRound(
    reduceTimeline,
    () => createTimeline(Math.random, seen),
    (next, before) => {
      const right = next.score > before.score;
      if (right) onCorrect(before.deck[0].category, next.streak);
      play(right ? (next.streak >= 3 ? "streak" : "correct") : "wrong");
      if (next.phase === "finished") setIsBest(onBest(next.score));
    },
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const done = game.phase === "finished";
  const [event] = game.deck;
  useEffect(() => {
    seen.push(...game.line.map((e) => e.id), ...game.deck.map((e) => e.id));
  }, []);
  // The gap just used is gone, so focus goes back to the event in hand.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [game.line.length]);

  // ---- Dragging: the same gaps, picked by pointer ----
  const line = useRef<HTMLOListElement>(null);
  const press = useRef<{ id: number; x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<{
    x: number;
    y: number;
    gap: number | null;
  } | null>(null);
  const pointer = useRef(0);
  const nearest = (y: number) => {
    const list = line.current;
    if (!list) return null;
    let best: { gap: number; far: number } | null = null;
    list.querySelectorAll(".gap").forEach((el, gap) => {
      const box = el.getBoundingClientRect();
      const far = Math.abs(box.top + box.height / 2 - y);
      if (!best || far < best.far) best = { gap, far };
    });
    // Letting go back on the card's own spot places nothing.
    const top = list.getBoundingClientRect().top;
    return y < top - 24
      ? null
      : ((best as { gap: number } | null)?.gap ?? null);
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const from = press.current;
    if (from?.id !== e.pointerId) return;
    const x = e.clientX - from.x;
    const y = e.clientY - from.y;
    if (!drag && Math.hypot(x, y) < SLOP) return;
    pointer.current = e.clientY;
    setDrag({ x, y, gap: nearest(e.clientY) });
  };
  const drop = (e: PointerEvent, cancelled = false) => {
    if (press.current?.id !== e.pointerId) return;
    press.current = null;
    if (!drag) return;
    setDrag(null);
    const gap = cancelled ? null : nearest(e.clientY);
    if (gap !== null) step({ type: "place", gap });
  };
  const dragging = !!drag;
  useEffect(() => {
    if (!dragging) return;
    let frame = 0;
    const scroll = () => {
      const y = pointer.current;
      const by =
        y > window.innerHeight - EDGE ? 7 : y < EDGE && window.scrollY ? -7 : 0;
      if (by) {
        window.scrollBy(0, by);
        setDrag((d) => d && { ...d, gap: nearest(y) });
      }
      frame = requestAnimationFrame(scroll);
    };
    frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, [dragging]);

  if (closed)
    return (
      <Finish
        info={info}
        title={`${game.score} of ${TIMELINE_PLACES}`}
        note={
          game.lives
            ? game.lives === TIMELINE_LIVES
              ? "A perfect line!"
              : "Events placed right"
            : "Out of lives"
        }
        isBest={isBest}
        happy={!!game.lives}
        kind="eagle"
        onAgain={onAgain}
        onExit={onExit}
      />
    );
  const at = game.line.findIndex((e) => e.id === game.last?.id);
  const status = !game.last
    ? "Tap a gap, or drag the card to it."
    : game.last.right
      ? "Right!"
      : at
        ? `Not there. It comes after “${game.line[at - 1].text}”.`
        : "Not there. It comes first.";
  const gap = (i: number) => {
    const before = game.line[i];
    const after = game.line[i - 1];
    return (
      <li className="gap-row">
        <button
          className={`gap ${drag?.gap === i ? "is-over" : ""}`}
          onClick={() => step({ type: "place", gap: i })}
          aria-label={
            !after
              ? `Earliest, before ${before.text}`
              : !before
                ? `Latest, after ${after.text}`
                : `Between ${after.text} and ${before.text}`
          }
        >
          <Plus size={18} strokeWidth={3} aria-hidden="true" />
          {!after ? "Earliest" : !before ? "Latest" : ""}
        </button>
      </li>
    );
  };
  return (
    <Stage
      info={info}
      onExit={onExit}
      className="is-timeline"
      top={
        <span className="timeline-top">
          <span className="round-tag">
            {TIMELINE_PLACES - game.deck.length + (done ? 0 : 1)} of{" "}
            {TIMELINE_PLACES}
          </span>
          <span
            className="lives"
            role="img"
            aria-label={`${game.lives} of ${TIMELINE_LIVES} lives left`}
          >
            {Array.from({ length: TIMELINE_LIVES }, (_, i) => (
              <Heart
                key={i}
                size={22}
                className={i < game.lives ? "is-on" : ""}
                aria-hidden="true"
              />
            ))}
          </span>
        </span>
      }
    >
      <div className="timeline-hand">
        {done ? (
          <>
            <h1 ref={heading} tabIndex={-1} className="timeline-over">
              {game.lives ? "The line is complete" : "Out of lives"}
            </h1>
            <button
              className="btn btn-go btn-block"
              onClick={() => {
                play("finish");
                setClosed(true);
              }}
            >
              See results <ArrowRight size={22} aria-hidden="true" />
            </button>
          </>
        ) : (
          <div
            className={`timeline-card ${drag ? "is-dragging" : ""}`}
            style={
              drag ? { transform: `translate(${drag.x}px, ${drag.y}px)` } : {}
            }
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={drop}
            onPointerCancel={(e) => drop(e, true)}
          >
            <GripVertical size={22} aria-hidden="true" />
            <h1 key={event.id} ref={heading} tabIndex={-1}>
              <span className="sr-only">Where does this go? </span>
              {event.text}
            </h1>
          </div>
        )}
        <p
          className={`arcade-status ${game.last ? (game.last.right ? "is-good" : "is-bad") : ""}`}
          role="status"
        >
          {status}
        </p>
      </div>
      <ol className="timeline" ref={line} aria-label="Timeline, earliest first">
        {!done && gap(0)}
        {game.line.map((e, i) => {
          const last = game.last?.id === e.id ? game.last : null;
          return (
            <Fragment key={e.id}>
              <li
                className={`placed ${last ? (last.right ? "is-right" : "is-wrong") : ""}`}
              >
                <span className="placed-text">{e.text}</span>
                <small>{dated(e)}</small>
                {last &&
                  (last.right ? (
                    <Check size={20} strokeWidth={3} aria-hidden="true" />
                  ) : (
                    <X size={20} strokeWidth={3} aria-hidden="true" />
                  ))}
              </li>
              {!done && gap(i + 1)}
            </Fragment>
          );
        })}
      </ol>
    </Stage>
  );
}
