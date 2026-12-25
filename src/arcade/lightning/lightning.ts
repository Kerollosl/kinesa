import { questions } from "../../data.ts";
import { deal } from "../deal.ts";
import type { Question, Random } from "../../types.ts";

export const LIGHTNING_MS = 60000;
export const LIGHTNING_PENALTY_MS = 3000;

export interface LightningGame {
  // The clock only runs while a question is open.
  phase: "question" | "reveal" | "finished";
  deck: Question[];
  index: number;
  choice: number | null;
  left: number;
  score: number;
  streak: number;
  missed: Question[];
}
export type LightningAction =
  | { type: "tick"; ms: number }
  | { type: "answer"; choice: number }
  | { type: "next" };

export const createLightning = (
  random: Random = Math.random,
  seen: string[] = [],
): LightningGame => ({
  phase: "question",
  deck: deal(questions, questions.length, random, seen),
  index: 0,
  choice: null,
  left: LIGHTNING_MS,
  score: 0,
  streak: 0,
  missed: [],
});

export function reduceLightning(
  game: LightningGame,
  action: LightningAction,
): LightningGame {
  if (action.type === "next") {
    if (game.phase !== "reveal") return game;
    if (game.left <= 0 || game.index + 1 >= game.deck.length)
      return { ...game, phase: "finished" };
    return { ...game, phase: "question", index: game.index + 1, choice: null };
  }
  if (game.phase !== "question") return game;
  if (action.type === "tick") {
    const left = Math.max(0, game.left - Math.max(0, action.ms));
    return { ...game, left, phase: left ? "question" : "finished" };
  }
  const question = game.deck[game.index];
  if (!(action.choice in question.answers)) return game;
  const right = action.choice === question.correct;
  return {
    ...game,
    phase: "reveal",
    choice: action.choice,
    score: game.score + (right ? 1 : 0),
    streak: right ? game.streak + 1 : 0,
    left: right ? game.left : Math.max(0, game.left - LIGHTNING_PENALTY_MS),
    missed: right ? game.missed : [...game.missed, question],
  };
}
