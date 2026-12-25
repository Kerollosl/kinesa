import content from "../../content/events.json" with { type: "json" };
import { deal } from "../deal.ts";
import type { Random } from "../../types.ts";

export interface TimelineEvent {
  id: string;
  // Place in the whole story, 1 first. Only events with an agreed order ship.
  order: number;
  category: string;
  text: string;
  when?: string;
  source: string;
}
export const events: TimelineEvent[] = content;
export const TIMELINE_PLACES = 7;
export const TIMELINE_LIVES = 3;

export interface TimelineGame {
  phase: "play" | "finished";
  // Placed events, earliest first.
  line: TimelineEvent[];
  // Events still to place; the first is the one in hand.
  deck: TimelineEvent[];
  lives: number;
  score: number;
  streak: number;
  last: { id: string; right: boolean } | null;
}
export interface TimelineAction {
  type: "place";
  // How many placed events come before the gap.
  gap: number;
}

export function createTimeline(
  random: Random = Math.random,
  seen: string[] = [],
): TimelineGame {
  const [first, ...deck] = deal(events, TIMELINE_PLACES + 1, random, seen);
  return {
    phase: "play",
    line: [first],
    deck,
    lives: TIMELINE_LIVES,
    score: 0,
    streak: 0,
    last: null,
  };
}

// The gap where an event belongs.
export const gapFor = (line: TimelineEvent[], event: TimelineEvent) =>
  line.filter((placed) => placed.order < event.order).length;

// A wrong gap costs a life, and the event still goes where it belongs.
export function reduceTimeline(
  game: TimelineGame,
  { gap }: TimelineAction,
): TimelineGame {
  const [event, ...deck] = game.deck;
  if (
    game.phase !== "play" ||
    !event ||
    !Number.isInteger(gap) ||
    gap < 0 ||
    gap > game.line.length
  )
    return game;
  const at = gapFor(game.line, event);
  const right = gap === at;
  const lives = game.lives - (right ? 0 : 1);
  return {
    phase: lives && deck.length ? "play" : "finished",
    line: [...game.line.slice(0, at), event, ...game.line.slice(at)],
    deck,
    lives,
    score: game.score + (right ? 1 : 0),
    streak: right ? game.streak + 1 : 0,
    last: { id: event.id, right },
  };
}
