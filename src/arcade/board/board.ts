import { categories, questions } from "../../data.ts";
import { drawQuestion, readSaved, saveLocal } from "../../engine.ts";
import { withAt } from "../deal.ts";
import type { Question, Random, Tier } from "../../types.ts";

export const BOARD_KEY = "kinesa-arcade-board";
export const BOARD_VERSION = 1;
export const BOARD_LEVELS: [Tier, number][] = [
  ["easy", 100],
  ["medium", 200],
  ["hard", 300],
];
const SQUARES = categories.length * BOARD_LEVELS.length;

export interface BoardSquare {
  question: string;
  // The player who opened it and whether they were right; null while closed.
  by: number | null;
  right: boolean;
}
export interface BoardGame {
  phase: "board" | "question" | "reveal" | "finished";
  names: string[];
  scores: number[];
  // Six categories in order, three squares each: 100, 200, 300.
  squares: BoardSquare[];
  double: number;
  turn: number;
  open: number | null;
  choice: number | null;
}
export type BoardAction =
  | { type: "open"; square: number }
  | { type: "answer"; choice: number }
  | { type: "next" };

export const valueOf = (square: number) =>
  BOARD_LEVELS[square % BOARD_LEVELS.length][1];
export const categoryOf = (square: number) =>
  categories[Math.floor(square / BOARD_LEVELS.length)];
export const worth = (game: BoardGame, square: number) =>
  valueOf(square) * (square === game.double ? 2 : 1);
export const questionAt = (game: BoardGame, square: number): Question =>
  questions.find((q) => q.id === game.squares[square].question)!;
// Everyone gets the same number of turns, so four players leave two squares.
export const turnsIn = (players: number) => SQUARES - (SQUARES % players);
export const turnsPlayed = (game: BoardGame) =>
  game.squares.filter((s) => s.by !== null).length;

export function createBoard(
  names: string[],
  random: Random = Math.random,
  recent: string[] = [],
): BoardGame {
  const used: string[] = [];
  return {
    phase: "board",
    names,
    scores: names.map(() => 0),
    squares: categories.flatMap((c) =>
      BOARD_LEVELS.map(([level]) => {
        const { id } = drawQuestion(c.id, used, level, random, recent);
        used.push(id);
        return { question: id, by: null, right: false };
      }),
    ),
    double: Math.floor(random() * SQUARES),
    turn: 0,
    open: null,
    choice: null,
  };
}

// A right answer scores the square; a wrong one costs nothing.
export function reduceBoard(game: BoardGame, action: BoardAction): BoardGame {
  switch (action.type) {
    case "open":
      if (game.phase !== "board" || game.squares[action.square]?.by !== null)
        return game;
      return {
        ...game,
        phase: "question",
        open: action.square,
        choice: null,
      };
    case "answer": {
      const { open } = game;
      if (game.phase !== "question" || open === null) return game;
      const question = questionAt(game, open);
      if (!(action.choice in question.answers)) return game;
      const right = action.choice === question.correct;
      return {
        ...game,
        phase: "reveal",
        choice: action.choice,
        scores: right
          ? withAt(
              game.scores,
              game.turn,
              game.scores[game.turn] + worth(game, open),
            )
          : game.scores,
        squares: withAt(game.squares, open, {
          ...game.squares[open],
          by: game.turn,
          right,
        }),
      };
    }
    case "next": {
      if (game.phase !== "reveal") return game;
      const done = turnsPlayed(game) >= turnsIn(game.names.length);
      return {
        ...game,
        phase: done ? "finished" : "board",
        turn: done ? game.turn : (game.turn + 1) % game.names.length,
        open: null,
        choice: null,
      };
    }
  }
}

export const leaders = (game: BoardGame) => {
  const best = Math.max(...game.scores);
  return game.names.filter((_, i) => game.scores[i] === best);
};

// Rebuilds a save from its opened squares, so scores and turns always agree.
// Anything that does not add up is dropped.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function restoreBoard(raw: any): BoardGame | null {
  const g = raw?.game;
  if (raw?.version !== BOARD_VERSION || !g || typeof g !== "object")
    return null;
  const { names, squares, double, open, choice } = g;
  if (
    !Array.isArray(names) ||
    names.length < 2 ||
    names.length > 4 ||
    names.some((n) => typeof n !== "string" || !n.trim() || n.length > 20) ||
    !Array.isArray(squares) ||
    squares.length !== SQUARES ||
    !Number.isInteger(double) ||
    double < 0 ||
    double >= SQUARES ||
    !["board", "question", "reveal"].includes(g.phase)
  )
    return null;
  const clean: BoardSquare[] = [];
  const scores = names.map(() => 0);
  const turns = names.map(() => 0);
  for (const [i, s] of squares.entries()) {
    const question = questions.find((q) => q.id === s?.question);
    if (!question || question.category !== categoryOf(i).id) return null;
    if (clean.some((other) => other.question === question.id)) return null;
    const by = s.by ?? null;
    if (by !== null && !(Number.isInteger(by) && by >= 0 && by < names.length))
      return null;
    const right = by !== null && s.right === true;
    if (by !== null) turns[by]++;
    if (right) scores[by] += valueOf(i) * (i === double ? 2 : 1);
    clean.push({ question: question.id, by, right });
  }
  const played = turns.reduce((a, b) => a + b, 0);
  const revealing = g.phase === "reveal";
  // During a reveal the turn still belongs to whoever just answered.
  const turn = (played - (revealing ? 1 : 0) + names.length) % names.length;
  const expected = (i: number) =>
    Math.floor(played / names.length) + (i < played % names.length ? 1 : 0);
  if (
    turns.some((n, i) => n !== expected(i)) ||
    played > turnsIn(names.length) ||
    (!revealing && played >= turnsIn(names.length))
  )
    return null;
  const game: BoardGame = {
    phase: g.phase,
    names,
    scores,
    squares: clean,
    double,
    turn,
    open: null,
    choice: null,
  };
  if (g.phase === "board") return game;
  if (!Number.isInteger(open) || !(open in clean)) return null;
  if (g.phase === "question")
    return clean[open].by === null ? { ...game, open } : null;
  const { correct } = questionAt(game, open);
  if (
    clean[open].by !== turn ||
    ![0, 1, 2, 3].includes(choice) ||
    (choice === correct) !== clean[open].right
  )
    return null;
  return { ...game, open, choice };
}
export const loadBoard = () => restoreBoard(readSaved(BOARD_KEY, null));
// A finished board has nothing to resume.
export const saveBoard = (game: BoardGame | null) =>
  saveLocal(
    BOARD_KEY,
    game && game.phase !== "finished" ? { version: BOARD_VERSION, game } : null,
  );
