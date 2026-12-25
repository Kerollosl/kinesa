import assert from "node:assert/strict";
import test from "node:test";
import { categories, questions } from "../src/data.ts";
import { seeded } from "../src/daily.ts";
import {
  BOARD_VERSION,
  createBoard,
  leaders,
  questionAt,
  reduceBoard,
  restoreBoard,
  turnsIn,
  turnsPlayed,
  valueOf,
} from "../src/arcade/board/board.ts";

const play = (game, square, right = true) => {
  const open = reduceBoard(game, { type: "open", square });
  const { correct } = questionAt(open, square);
  return reduceBoard(open, {
    type: "answer",
    choice: right ? correct : (correct + 1) % 4,
  });
};
const save = (game) =>
  JSON.parse(JSON.stringify({ version: BOARD_VERSION, game }));

test("a board has one question per category and level, and one double", () => {
  const game = createBoard(["A", "B"], seeded("b"));
  assert.equal(game.squares.length, 18);
  assert.equal(new Set(game.squares.map((s) => s.question)).size, 18);
  game.squares.forEach((s, i) => {
    const q = questions.find((item) => item.id === s.question);
    assert.equal(q.category, categories[Math.floor(i / 3)].id);
    assert.equal(q.difficulty, ["easy", "medium", "hard"][i % 3]);
  });
  assert.ok(game.double >= 0 && game.double < 18);
});

test("right answers score, doubles count twice, wrong ones cost nothing", () => {
  let game = { ...createBoard(["A", "B"], seeded("b")), double: 1 };
  game = reduceBoard(play(game, 1), { type: "next" });
  assert.deepEqual(game.scores, [400, 0]);
  assert.equal(game.turn, 1);
  game = reduceBoard(play(game, 5, false), { type: "next" });
  assert.deepEqual(game.scores, [400, 0]);
  assert.equal(game.turn, 0);
  assert.equal(reduceBoard(game, { type: "open", square: 5 }), game);
  assert.equal(reduceBoard(game, { type: "open", square: 18 }), game);
});

test("everyone gets the same number of turns", () => {
  for (const [players, turns] of [
    [2, 18],
    [3, 18],
    [4, 16],
  ]) {
    assert.equal(turnsIn(players), turns);
    let game = createBoard(
      Array.from({ length: players }, (_, i) => `P${i + 1}`),
      seeded("b"),
    );
    for (let i = 0; i < turns; i++) {
      assert.equal(game.phase, "board");
      game = reduceBoard(play(game, i), { type: "next" });
    }
    assert.equal(game.phase, "finished");
    assert.equal(turnsPlayed(game), turns);
  }
});

test("a tie names every leader", () => {
  const game = createBoard(["A", "B", "C"], seeded("b"));
  assert.deepEqual(leaders({ ...game, scores: [200, 500, 500] }), ["B", "C"]);
});

test("saves come back in every phase", () => {
  let game = createBoard(["A", "B", "C"], seeded("s"));
  assert.deepEqual(restoreBoard(save(game)), game);
  const open = reduceBoard(game, { type: "open", square: 4 });
  assert.deepEqual(restoreBoard(save(open)), open);
  const shown = play(game, 4);
  assert.deepEqual(restoreBoard(save(shown)), shown);
  game = reduceBoard(shown, { type: "next" });
  assert.deepEqual(restoreBoard(save(game)), game);
  const last = Array.from({ length: 18 }, (_, i) => i).reduce(
    (g, i) =>
      i < 17
        ? reduceBoard(play(g, i, i % 2 > 0), { type: "next" })
        : play(g, i),
    createBoard(["A", "B"], seeded("s")),
  );
  assert.deepEqual(restoreBoard(save(last)), last);
});

test("saves that do not add up are dropped", () => {
  const game = reduceBoard(play(createBoard(["A", "B"], seeded("s")), 4), {
    type: "next",
  });
  const good = save(game).game;
  const swap = (i, patch) =>
    good.squares.map((s, n) => (n === i ? { ...s, ...patch } : s));
  for (const bad of [
    { ...good, names: ["A"] },
    { ...good, names: ["A", 5] },
    { ...good, names: ["A", "x".repeat(21)] },
    { ...good, squares: good.squares.slice(1) },
    { ...good, squares: swap(0, { question: "bible-999" }) },
    { ...good, squares: swap(0, { question: good.squares[4].question }) },
    { ...good, squares: swap(0, { by: 7 }) },
    { ...good, squares: swap(4, { by: 1 }) },
    { ...good, double: 18 },
    { ...good, phase: "finished" },
    { ...good, phase: "question", open: 4 },
    { ...good, phase: "question", open: null },
    { ...good, phase: "reveal", open: 4, choice: 9 },
  ])
    assert.equal(restoreBoard({ version: BOARD_VERSION, game: bad }), null);
  for (const raw of [null, 4, {}, { version: 2, game: good }])
    assert.equal(restoreBoard(raw), null);
  // A tampered score is worked out again from the squares.
  const honest = restoreBoard({
    version: BOARD_VERSION,
    game: { ...good, scores: [9999, 0] },
  });
  assert.equal(honest.scores[0], valueOf(4) * (game.double === 4 ? 2 : 1));
});
