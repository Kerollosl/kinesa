import content from "../../content/top-answers.json" with { type: "json" };
import { deal } from "../deal.ts";
import type { Random } from "../../types.ts";

export interface TopList {
  id: string;
  prompt: string;
  // `also` holds other names the reader should accept.
  answers: { text: string; also?: string }[];
  source: string;
}
export const lists: TopList[] = content;
export const TOP_ROUNDS = 4;
export const TOP_STRIKES = 3;
export const TOP_POINTS = 10;

export interface TopGame {
  // ready: hand the phone over. play: a team answers. steal: the other team
  // gets one try. reveal: everyone sees the whole list.
  phase: "ready" | "play" | "steal" | "reveal" | "finished";
  teams: [string, string];
  scores: [number, number];
  lists: TopList[];
  round: number;
  found: number[];
  strikes: number;
  // Who won the last round, how much, and whether it was a steal.
  won: { team: number; points: number; stolen: boolean } | null;
  // The state before the last tap, so a slip can be taken back.
  before: TopGame | null;
}
export type TopAction =
  | { type: "begin" }
  | { type: "found"; answer: number }
  | { type: "miss" }
  | { type: "undo" }
  | { type: "next" };

export const createTop = (
  teams: [string, string],
  random: Random = Math.random,
  seen: string[] = [],
): TopGame => ({
  phase: "ready",
  teams,
  scores: [0, 0],
  lists: deal(lists, TOP_ROUNDS, random, seen),
  round: 0,
  found: [],
  strikes: 0,
  won: null,
  before: null,
});

// Teams take turns to go first.
export const startingTeam = (game: TopGame) => game.round % 2;
export const potOf = (game: TopGame) => game.found.length * TOP_POINTS;

function award(game: TopGame, team: number, stolen: boolean): TopGame {
  const points = potOf(game);
  const scores: [number, number] = [...game.scores];
  scores[team] += points;
  return { ...game, phase: "reveal", scores, won: { team, points, stolen } };
}

export function reduceTop(game: TopGame, action: TopAction): TopGame {
  const team = startingTeam(game);
  const list = game.lists[game.round];
  const guessing = game.phase === "play" || game.phase === "steal";
  const before = { ...game, before: null };
  switch (action.type) {
    case "begin":
      return game.phase === "ready" ? { ...game, phase: "play" } : game;
    case "found": {
      if (
        !guessing ||
        !(action.answer in list.answers) ||
        game.found.includes(action.answer)
      )
        return game;
      const next = { ...game, found: [...game.found, action.answer], before };
      if (game.phase === "steal") return award(next, 1 - team, true);
      return next.found.length === list.answers.length
        ? award(next, team, false)
        : next;
    }
    case "miss": {
      if (!guessing) return game;
      if (game.phase === "steal")
        return award({ ...game, before }, team, false);
      const strikes = game.strikes + 1;
      return {
        ...game,
        strikes,
        phase: strikes >= TOP_STRIKES ? "steal" : "play",
        before,
      };
    }
    case "undo":
      return game.before && game.phase !== "finished" ? game.before : game;
    case "next":
      if (game.phase !== "reveal") return game;
      if (game.round + 1 >= game.lists.length)
        return { ...game, phase: "finished", before: null };
      return {
        ...game,
        phase: "ready",
        round: game.round + 1,
        found: [],
        strikes: 0,
        won: null,
        before: null,
      };
  }
}
