import content from "../../content/quotes.json" with { type: "json" };
import { deal, shuffle } from "../deal.ts";
import type { Question, Random } from "../../types.ts";

export interface Quote {
  id: string;
  category: string;
  quote: string;
  speaker: string;
  others: string[];
  explanation: string;
  source: string;
}
export const quotes: Quote[] = content;
export const WHO_ROUND = 10;

export interface WhoGame {
  phase: "question" | "reveal" | "finished";
  questions: Question[];
  index: number;
  choice: number | null;
  score: number;
  streak: number;
  missed: Question[];
}
export type WhoAction = { type: "answer"; choice: number } | { type: "next" };

// A quote asked as an ordinary question, its four speakers mixed.
export function quoteQuestion(
  quote: Quote,
  random: Random = Math.random,
): Question {
  const answers = shuffle([quote.speaker, ...quote.others], random);
  return {
    id: quote.id,
    category: quote.category,
    difficulty: "medium",
    text: `“${quote.quote}”`,
    answers,
    correct: answers.indexOf(quote.speaker),
    explanation: quote.explanation,
    source: quote.source,
  };
}

export const createWho = (
  random: Random = Math.random,
  seen: string[] = [],
): WhoGame => ({
  phase: "question",
  questions: deal(quotes, WHO_ROUND, random, seen).map((q) =>
    quoteQuestion(q, random),
  ),
  index: 0,
  choice: null,
  score: 0,
  streak: 0,
  missed: [],
});

export function reduceWho(game: WhoGame, action: WhoAction): WhoGame {
  if (action.type === "next") {
    if (game.phase !== "reveal") return game;
    if (game.index + 1 >= game.questions.length)
      return { ...game, phase: "finished" };
    return { ...game, phase: "question", index: game.index + 1, choice: null };
  }
  const question = game.questions[game.index];
  if (game.phase !== "question" || !(action.choice in question.answers))
    return game;
  const right = action.choice === question.correct;
  return {
    ...game,
    phase: "reveal",
    choice: action.choice,
    score: game.score + (right ? 1 : 0),
    streak: right ? game.streak + 1 : 0,
    missed: right ? game.missed : [...game.missed, question],
  };
}
