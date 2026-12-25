import content from "../../content/emoji.json" with { type: "json" };
import { deal, shuffle, withAt } from "../deal.ts";
import type { Random } from "../../types.ts";

export interface EmojiPuzzle {
  id: string;
  category: string;
  emoji: string;
  answer: string;
  kind: string;
  explanation: string;
  source: string;
}
export const puzzles: EmojiPuzzle[] = content;
export const EMOJI_ROUND = 5;
export const EMOJI_HINTS = 2;

export interface EmojiGame {
  phase: "play" | "solved" | "shown" | "finished";
  puzzles: EmojiPuzzle[];
  // The letter bank for each puzzle, dealt up front.
  banks: string[][];
  index: number;
  // One entry per letter box: the bank tile in it, or null.
  boxes: (number | null)[];
  // Boxes filled by a hint; these stay put.
  locked: number[];
  hints: number;
  // Every box is full, but the answer is not right yet.
  wrong: boolean;
  solved: number;
  streak: number;
  missed: EmojiPuzzle[];
}
export type EmojiAction =
  | { type: "tile"; tile: number }
  | { type: "letter"; letter: string }
  | { type: "box"; box: number }
  | { type: "back" }
  | { type: "hint" }
  | { type: "show" }
  | { type: "next" };

export const lettersOf = (answer: string) => answer.replace(/[^A-Z]/g, "");

// The answer's letters plus a few extras, up to an even bank of 12, 14 or 16.
const COMMON = "AEIORSTNLDMH";
export function letterBank(answer: string, random: Random = Math.random) {
  const letters = lettersOf(answer).split("");
  const size = Math.min(
    16,
    Math.max(12, Math.ceil(letters.length / 2) * 2 + 2),
  );
  while (letters.length < size)
    letters.push(COMMON[Math.floor(random() * COMMON.length)]);
  return shuffle(letters, random);
}

const emptyBoxes = (puzzle: EmojiPuzzle) =>
  Array<number | null>(lettersOf(puzzle.answer).length).fill(null);

export function createEmoji(
  random: Random = Math.random,
  seen: string[] = [],
): EmojiGame {
  const dealt = deal(puzzles, EMOJI_ROUND, random, seen);
  return {
    phase: "play",
    puzzles: dealt,
    banks: dealt.map((p) => letterBank(p.answer, random)),
    index: 0,
    boxes: emptyBoxes(dealt[0]),
    locked: [],
    hints: EMOJI_HINTS,
    wrong: false,
    solved: 0,
    streak: 0,
    missed: [],
  };
}

// Puts new letters in the boxes and checks them once every box is full.
function fill(game: EmojiGame, boxes: (number | null)[]): EmojiGame {
  const bank = game.banks[game.index];
  const full = boxes.every((tile) => tile !== null);
  const word = boxes.map((tile) => (tile === null ? "" : bank[tile])).join("");
  const right = full && word === lettersOf(game.puzzles[game.index].answer);
  return {
    ...game,
    boxes,
    wrong: full && !right,
    ...(right
      ? {
          phase: "solved" as const,
          solved: game.solved + 1,
          streak: game.streak + 1,
        }
      : {}),
  };
}

export function reduceEmoji(game: EmojiGame, action: EmojiAction): EmojiGame {
  if (action.type === "next") {
    if (game.phase !== "solved" && game.phase !== "shown") return game;
    const index = game.index + 1;
    if (index >= game.puzzles.length) return { ...game, phase: "finished" };
    return {
      ...game,
      phase: "play",
      index,
      boxes: emptyBoxes(game.puzzles[index]),
      locked: [],
      hints: EMOJI_HINTS,
      wrong: false,
    };
  }
  if (game.phase !== "play") return game;
  const bank = game.banks[game.index];
  const answer = lettersOf(game.puzzles[game.index].answer);
  switch (action.type) {
    case "tile": {
      const box = game.boxes.indexOf(null);
      if (box < 0 || !(action.tile in bank) || game.boxes.includes(action.tile))
        return game;
      return fill(game, withAt(game.boxes, box, action.tile));
    }
    case "letter": {
      const tile = bank.findIndex(
        (letter, i) => letter === action.letter && !game.boxes.includes(i),
      );
      return tile < 0 ? game : reduceEmoji(game, { type: "tile", tile });
    }
    case "box":
      if (game.locked.includes(action.box) || game.boxes[action.box] == null)
        return game;
      return fill(game, withAt(game.boxes, action.box, null));
    case "back": {
      const box = game.boxes.reduce<number>(
        (last, tile, i) =>
          tile !== null && !game.locked.includes(i) ? i : last,
        -1,
      );
      return box < 0 ? game : fill(game, withAt(game.boxes, box, null));
    }
    case "hint": {
      if (!game.hints) return game;
      // The first box that does not already hold its right letter.
      const box = game.boxes.findIndex(
        (tile, i) => tile === null || bank[tile] !== answer[i],
      );
      if (box < 0) return game;
      const free = (i: number) => {
        const at = game.boxes.indexOf(i);
        return at < 0 || (!game.locked.includes(at) && bank[i] !== answer[at]);
      };
      // Prefer a tile that is not in use; otherwise move a misplaced one.
      const options = bank
        .map((_, i) => i)
        .filter((i) => bank[i] === answer[box] && free(i));
      const tile = options.find((i) => !game.boxes.includes(i)) ?? options[0];
      if (tile === undefined) return game;
      const boxes = game.boxes.map((t) => (t === tile ? null : t));
      boxes[box] = tile;
      return fill(
        { ...game, hints: game.hints - 1, locked: [...game.locked, box] },
        boxes,
      );
    }
    case "show":
      return {
        ...game,
        phase: "shown",
        streak: 0,
        wrong: false,
        missed: [...game.missed, game.puzzles[game.index]],
      };
  }
}
