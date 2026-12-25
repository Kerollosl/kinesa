import assert from "node:assert/strict";
import test from "node:test";
import { blankStats, migrateStats, recordBest } from "../src/progress.ts";

const old = {
  version: 2,
  games: 9,
  wins: 4,
  correct: 120,
  badges: ["bible"],
  xp: 1840,
  bestStreak: 6,
  categoryCorrect: { bible: 26 },
  daily: { lastDate: null, streak: 0, best: 5, freezes: 1, results: {} },
};

test("progress saved before the arcade loads unchanged", () => {
  assert.deepEqual(migrateStats(old), old);
  assert.equal("arcade" in blankStats(), false);
});

test("arcade bests survive a reload; anything else in there is dropped", () => {
  const { stats } = recordBest(migrateStats(old), "lightning", 12);
  assert.deepEqual(migrateStats(JSON.parse(JSON.stringify(stats))), stats);
  assert.deepEqual(
    migrateStats({
      ...old,
      arcade: { lightning: 7, who: -1, emoji: "5", timeline: 1.5, chess: 3 },
    }).arcade,
    { lightning: 7 },
  );
  for (const arcade of [null, 5, "x", [], { who: null }])
    assert.equal(migrateStats({ ...old, arcade }).arcade, undefined);
});

test("only a better result is a new best", () => {
  const first = recordBest(blankStats(), "who", 6);
  assert.equal(first.beaten, true);
  assert.equal(recordBest(first.stats, "who", 6).beaten, false);
  assert.equal(recordBest(first.stats, "who", 4).stats, first.stats);
  assert.equal(recordBest(first.stats, "who", 7).stats.arcade.who, 7);
  assert.equal(recordBest(blankStats(), "who", 0).beaten, false);
});
