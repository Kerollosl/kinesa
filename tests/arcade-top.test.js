import assert from "node:assert/strict";
import test from "node:test";
import { seeded } from "../src/daily.ts";
import { TOP_ROUNDS, createTop, reduceTop } from "../src/arcade/top/top.ts";

const run = (game, ...actions) =>
  actions.reduce(
    (g, a) =>
      reduceTop(
        g,
        typeof a === "number" ? { type: "found", answer: a } : { type: a },
      ),
    game,
  );
const fresh = () => createTop(["Reds", "Blues"], seeded("t"));

test("finding the whole list wins the round for the team answering", () => {
  let game = run(fresh(), "begin");
  const count = game.lists[0].answers.length;
  for (let i = 0; i < count; i++) game = run(game, i);
  assert.equal(game.phase, "reveal");
  assert.deepEqual(game.scores, [count * 10, 0]);
  assert.deepEqual(game.won, { team: 0, points: count * 10, stolen: false });
});

test("three strikes open a steal, which takes the round or leaves it", () => {
  const steal = run(fresh(), "begin", 0, "miss", 1, "miss", "miss");
  assert.equal(steal.phase, "steal");
  const stolen = run(steal, 2);
  assert.deepEqual(stolen.scores, [0, 30]);
  assert.equal(stolen.won.stolen, true);
  const kept = run(steal, "miss");
  assert.deepEqual(kept.scores, [20, 0]);
  assert.equal(kept.won.stolen, false);
});

test("an answer counts once, and only one on the list", () => {
  const game = run(fresh(), "begin", 0);
  assert.equal(run(game, 0), game);
  assert.equal(run(game, 99), game);
  assert.equal(run(fresh(), 0).found.length, 0);
});

test("undo takes back the last tap, including the end of a round", () => {
  const game = run(fresh(), "begin", 0);
  const undone = run(game, "miss", "undo");
  assert.deepEqual({ ...undone, before: null }, { ...game, before: null });
  const steal = run(game, "miss", "miss", "miss");
  const back = run(steal, "miss", "undo");
  assert.equal(back.phase, "steal");
  assert.deepEqual(back.scores, [0, 0]);
  assert.equal(run(back, "undo"), back);
});

test("teams take turns to start, and four rounds end the game", () => {
  let game = fresh();
  assert.equal(new Set(game.lists.map((l) => l.id)).size, TOP_ROUNDS);
  for (let round = 0; round < TOP_ROUNDS; round++) {
    assert.equal(game.phase, "ready");
    game = run(game, "begin", 0, "miss", "miss", "miss", "miss", "next");
  }
  assert.equal(game.phase, "finished");
  assert.deepEqual(game.scores, [20, 20]);
});
