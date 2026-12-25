import content from "../../content/words.json" with { type: "json" };
import { dateFromKey, dayKey } from "../../calendar.ts";
import { seeded } from "../../daily.ts";
import { readSaved, saveLocal } from "../../engine.ts";
import { shuffle } from "../deal.ts";

export interface DailyWord {
  id: string;
  category: string;
  word: string;
  clue: string;
  source: string;
}
export const words: DailyWord[] = content;
export const WORD_TRIES = 6;
export const WORD_KEY = "kinesa-arcade-word";
export const WORD_VERSION = 1;

export type Mark = "hit" | "near" | "miss";
export interface WordGame {
  phase: "play" | "won" | "lost";
  day: string;
  answer: DailyWord;
  guesses: string[];
  draft: string;
  clue: boolean;
  // Days solved in a row, and the last day that counted.
  streak: number;
  lastWon: string | null;
}
export type WordAction =
  | { type: "letter"; letter: string }
  | { type: "back" }
  | { type: "enter" }
  | { type: "clue" };

const DAY = 86400000;
const dayNumber = (day: string) => {
  const date = dateFromKey(day) ?? new Date();
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY;
};

// Everyone gets the same word on a date, and no word returns until the whole
// list has been used.
export function wordFor(day: string) {
  const n = dayNumber(day);
  const cycle = Math.floor(n / words.length);
  const order = shuffle(words, seeded(`kinesa-word-${cycle}`));
  return order[n - cycle * words.length];
}

// Letters in place first, then the rest while copies last.
export function markGuess(guess: string, answer: string): Mark[] {
  const spare = [...answer].filter((letter, i) => guess[i] !== letter);
  return [...guess].map((letter, i) => {
    if (answer[i] === letter) return "hit";
    const at = spare.indexOf(letter);
    if (at < 0) return "miss";
    spare.splice(at, 1);
    return "near";
  });
}

// The best thing known about each letter tried, for the keyboard.
export function letterMarks(guesses: string[], answer: string) {
  const known: Record<string, Mark> = {};
  for (const guess of guesses)
    markGuess(guess, answer).forEach((mark, i) => {
      const letter = guess[i];
      if (mark === "hit" || !known[letter] || known[letter] === "miss")
        known[letter] = mark;
    });
  return known;
}

const isYesterday = (last: string | null, day: string) =>
  !!last && dayNumber(day) - dayNumber(last) === 1;

const phaseOf = (guesses: string[], answer: string): WordGame["phase"] =>
  guesses.at(-1) === answer
    ? "won"
    : guesses.length >= WORD_TRIES
      ? "lost"
      : "play";

export function reduceWord(game: WordGame, action: WordAction): WordGame {
  if (game.phase !== "play") return game;
  const { word } = game.answer;
  switch (action.type) {
    case "letter":
      if (game.draft.length >= word.length || !/^[A-Z]$/.test(action.letter))
        return game;
      return { ...game, draft: game.draft + action.letter };
    case "back":
      return game.draft ? { ...game, draft: game.draft.slice(0, -1) } : game;
    case "clue":
      return game.clue ? game : { ...game, clue: true };
    case "enter": {
      if (game.draft.length !== word.length) return game;
      const guesses = [...game.guesses, game.draft];
      const phase = phaseOf(guesses, word);
      return {
        ...game,
        phase,
        guesses,
        draft: "",
        ...(phase === "won"
          ? {
              streak: isYesterday(game.lastWon, game.day) ? game.streak + 1 : 1,
              lastWon: game.day,
            }
          : {}),
      };
    }
  }
}

// The save is untrusted JSON. Today's guesses come back only when they fit
// today's word; an older day leaves just its streak behind.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function restoreWord(raw: any, day = dayKey()): WordGame {
  const valid = raw && typeof raw === "object" && raw.version === WORD_VERSION;
  const lastWon =
    valid && typeof raw.lastWon === "string" && dateFromKey(raw.lastWon)
      ? raw.lastWon
      : null;
  const fresh: WordGame = {
    phase: "play",
    day,
    answer: wordFor(day),
    guesses: [],
    draft: "",
    clue: false,
    streak:
      lastWon && Number.isInteger(raw.streak) && raw.streak > 0
        ? raw.streak
        : 0,
    lastWon,
  };
  if (!valid || raw.day !== day || !Array.isArray(raw.guesses)) return fresh;
  // A day keeps the word it started with, even if the list has changed since.
  const answer = words.find((w) => w.id === raw.word);
  if (!answer || raw.guesses.length > WORD_TRIES) return fresh;
  const fits = raw.guesses.every(
    (guess: unknown, i: number) =>
      typeof guess === "string" &&
      /^[A-Z]+$/.test(guess) &&
      guess.length === answer.word.length &&
      (guess !== answer.word || i === raw.guesses.length - 1),
  );
  if (!fits) return fresh;
  return {
    ...fresh,
    answer,
    guesses: raw.guesses,
    clue: raw.clue === true,
    phase: phaseOf(raw.guesses, answer.word),
  };
}
export const loadWord = (day = dayKey()) =>
  restoreWord(readSaved(WORD_KEY, null), day);
export const saveWord = (game: WordGame) =>
  saveLocal(WORD_KEY, {
    version: WORD_VERSION,
    day: game.day,
    word: game.answer.id,
    guesses: game.guesses,
    clue: game.clue,
    streak: game.streak,
    lastWon: game.lastWon,
  });

const SQUARES: Record<Mark, string> = { hit: "🟩", near: "🟨", miss: "⬛" };
// The result as coloured squares, with no letters to spoil it.
export const shareGrid = (game: WordGame, appName: string) =>
  [
    `${appName}: Daily Word ${game.day} ${game.phase === "won" ? game.guesses.length : "X"}/${WORD_TRIES}`,
    ...game.guesses.map((guess) =>
      markGuess(guess, game.answer.word)
        .map((mark) => SQUARES[mark])
        .join(""),
    ),
  ].join("\n");
