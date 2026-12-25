import assert from "node:assert/strict";
import test from "node:test";
import { dayKey } from "../src/calendar.ts";
import {
  WORD_TRIES,
  WORD_VERSION,
  letterMarks,
  markGuess,
  reduceWord,
  restoreWord,
  shareGrid,
  wordFor,
  words,
} from "../src/arcade/word/word.ts";

const DAY = "2027-03-10";
const enter = (game, text) =>
  reduceWord(
    [...text].reduce(
      (g, letter) => reduceWord(g, { type: "letter", letter }),
      game,
    ),
    { type: "enter" },
  );
const miss = (game) =>
  (game.answer.word[0] === "Z" ? "Q" : "Z").repeat(game.answer.word.length);
const save = (game) => ({
  version: WORD_VERSION,
  day: game.day,
  word: game.answer.id,
  guesses: game.guesses,
  clue: game.clue,
  streak: game.streak,
  lastWon: game.lastWon,
});

test("one word a day, the same for everyone, with no repeat inside a cycle", () => {
  assert.equal(wordFor(DAY), wordFor(DAY));
  // Find where a cycle starts, then walk through all of it.
  const first = Math.ceil(20000 / words.length) * words.length;
  const days = words.map((_, i) => {
    const d = new Date((first + i) * 86400000);
    return dayKey(
      new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
    );
  });
  assert.equal(new Set(days.map((d) => wordFor(d).id)).size, words.length);
});

test("marks count each letter only as often as the answer has it", () => {
  assert.deepEqual(markGuess("SARAH", "SARAH"), Array(5).fill("hit"));
  assert.deepEqual(markGuess("AAAAA", "SARAH"), [
    "miss",
    "hit",
    "miss",
    "hit",
    "miss",
  ]);
  assert.deepEqual(markGuess("ABBA", "BABY"), ["near", "near", "hit", "miss"]);
  assert.deepEqual(letterMarks(["AAAAA", "HSRZZ"], "SARAH"), {
    A: "hit",
    H: "near",
    S: "near",
    R: "hit",
    Z: "miss",
  });
});

test("only full guesses count, and six wrong ones end the day", () => {
  let game = restoreWord(null, DAY);
  assert.equal(reduceWord(game, { type: "enter" }), game);
  assert.equal(reduceWord(game, { type: "back" }), game);
  assert.equal(reduceWord(game, { type: "letter", letter: "1" }), game);
  for (let i = 0; i < WORD_TRIES; i++) game = enter(game, miss(game));
  assert.equal(game.phase, "lost");
  assert.equal(game.streak, 0);
  assert.equal(enter(game, game.answer.word), game);
});

test("solving on days in a row grows the streak; a missed day restarts it", () => {
  let game = restoreWord(null, DAY);
  game = enter(game, game.answer.word);
  assert.equal(game.phase, "won");
  assert.equal(game.streak, 1);
  let next = restoreWord(save(game), "2027-03-11");
  assert.equal(next.phase, "play");
  next = enter(next, next.answer.word);
  assert.equal(next.streak, 2);
  let later = restoreWord(save(next), "2027-03-14");
  later = enter(later, later.answer.word);
  assert.equal(later.streak, 1);
});

test("today's guesses come back; another day's do not", () => {
  let game = restoreWord(null, DAY);
  game = reduceWord(enter(game, miss(game)), { type: "clue" });
  assert.deepEqual(restoreWord(save(game), DAY), game);
  const next = restoreWord(save(game), "2027-03-11");
  assert.deepEqual(next.guesses, []);
  assert.equal(next.clue, false);
});

test("damaged saves start the day fresh", () => {
  const game = restoreWord(null, DAY);
  const good = save(enter(game, miss(game)));
  const word = game.answer.word;
  for (const bad of [
    null,
    "x",
    [],
    { ...good, version: 9 },
    { ...good, word: "word-0" },
    { ...good, guesses: "ABC" },
    { ...good, guesses: ["A"] },
    { ...good, guesses: [word, word] },
    { ...good, guesses: Array(7).fill(miss(game)) },
    { ...good, guesses: [42] },
  ])
    assert.deepEqual(restoreWord(bad, DAY).guesses, [], JSON.stringify(bad));
  const odd = restoreWord({ ...good, streak: -4, lastWon: "2027-02-31" }, DAY);
  assert.equal(odd.streak, 0);
  assert.equal(odd.lastWon, null);
});

test("the share grid holds squares and no letters of the answer", () => {
  let game = restoreWord(null, DAY);
  game = enter(enter(game, miss(game)), game.answer.word);
  const [title, ...rows] = shareGrid(game, "Coptic Trivia").split("\n");
  assert.equal(title, `Coptic Trivia: Daily Word ${DAY} 2/6`);
  assert.equal(rows.length, 2);
  assert.match(rows[0], /^⬛+$/u);
  assert.match(rows[1], /^🟩+$/u);
});
