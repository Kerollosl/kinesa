import test from "node:test";
import assert from "node:assert/strict";
import {
  SEEN_LIMIT,
  SEEN_VERSION,
  rememberSeen,
  restoreSeen,
} from "../src/seen.ts";
import { createGame, getQuestion } from "../src/engine.ts";
import {
  answerClassic,
  choosePick,
  createClassic,
  landOn,
} from "../src/classic.ts";
import { MATCH_VERSION, restoreMatch } from "../src/session.ts";
import { categories, questions } from "../src/data.ts";

const ids = (category, difficulty = null) =>
  questions
    .filter(
      (q) =>
        q.category === category && (!difficulty || q.difficulty === difficulty),
    )
    .map((q) => q.id);
// Every roll of the die, so a draw is checked whatever the random number.
const rolls = Array.from({ length: 20 }, (_, i) => () => i / 20);

test("the recently-seen ring keeps known questions once each, newest last", () => {
  const [a, b, c] = questions.map((q) => q.id);
  assert.deepEqual(rememberSeen([], a), [a]);
  assert.deepEqual(rememberSeen([a, b], c), [a, b, c]);
  assert.deepEqual(rememberSeen([a, b, c], a), [b, c, a], "a repeat moves up");
  const before = [a, b];
  rememberSeen(before, c);
  assert.deepEqual(before, [a, b], "the ring is not changed in place");
  let ring = [];
  for (let i = 0; i < SEEN_LIMIT + 10; i++)
    ring = rememberSeen(ring, `made-up-${i}`);
  assert.equal(ring.length, SEEN_LIMIT);
  assert.equal(ring.at(-1), `made-up-${SEEN_LIMIT + 9}`);
  assert.equal(ring[0], "made-up-10", "the oldest fall off first");
});

test("a saved ring is checked on load, and a device without one starts empty", () => {
  const [a, b, c] = questions.map((q) => q.id);
  // Saves made before the ring existed have no such key.
  assert.deepEqual(restoreSeen(null), []);
  assert.deepEqual(restoreSeen(undefined), []);
  assert.deepEqual(restoreSeen("garbage"), []);
  assert.deepEqual(restoreSeen([a, b]), []);
  assert.deepEqual(restoreSeen({ version: SEEN_VERSION, ids: "nope" }), []);
  assert.deepEqual(restoreSeen({ version: 99, ids: [a] }), []);
  assert.deepEqual(
    restoreSeen({
      version: SEEN_VERSION,
      ids: [a, 7, "nope-1", b, null, a, c],
    }),
    [b, a, c],
    "unknown ids go, and a repeat keeps its latest place",
  );
  const long = Array.from({ length: SEEN_LIMIT + 50 }, (_, i) => ({
    version: SEEN_VERSION,
    ids: [questions[i % questions.length].id],
  })).flatMap((s) => s.ids);
  assert.ok(
    restoreSeen({ version: SEEN_VERSION, ids: long }).length <= SEEN_LIMIT,
  );
});

test("a new game starts with questions the player has not seen lately", () => {
  for (const c of categories) {
    const all = ids(c.id);
    const recent = all.slice(0, all.length - 2);
    const fresh = all.slice(-2);
    for (const random of rolls) {
      assert.ok(fresh.includes(getQuestion(c.id, [], random, null, recent).id));
      const classic = landOn(
        createClassic([{ name: "A" }, { name: "B" }]),
        categories.indexOf(c),
        random,
        recent,
      );
      assert.ok(fresh.includes(classic.question.id));
    }
  }
});

test("when every candidate was seen lately, the ones seen longest ago come back first", () => {
  const all = ids("bible");
  // Seen in bank order: the first half is the older half.
  const older = all.slice(0, Math.ceil(all.length / 2));
  for (const random of rolls)
    assert.ok(older.includes(getQuestion("bible", [], random, null, all).id));
  // Without a ring nothing changes: any question can come up.
  const any = new Set(
    rolls.map((random) => getQuestion("bible", [], random).id),
  );
  assert.ok(any.size > older.length / 2);
});

test("the tier and this game's own questions still come before freshness", () => {
  const easy = ids("saints", "easy");
  const others = ids("saints").filter((id) => !easy.includes(id));
  // Every easy question was seen lately and the rest were not: Easy stays easy.
  for (const random of rolls)
    assert.ok(
      easy.includes(getQuestion("saints", [], random, "easy", easy).id),
    );
  // A question already asked in this game never comes back while others are left.
  const used = others.slice(0, 3);
  for (const random of rolls) {
    const q = getQuestion("saints", used, random, null, easy);
    assert.ok(!used.includes(q.id));
    assert.ok(!easy.includes(q.id), "and it is still a fresh one");
  }
  // A pick asks a step harder, fresh or not.
  const hard = ids("history", "hard");
  const game = {
    ...createClassic([{ name: "A" }, { name: "B" }], () => 0, {
      settings: { tier: "medium" },
    }),
    phase: "pick",
  };
  for (const random of rolls) {
    const picked = choosePick(game, "history", random, hard);
    assert.ok(hard.includes(picked.question.id));
    assert.equal(picked.challenge, "history");
  }
});

test("the ring stays out of the saved game, and older saves load as before", () => {
  const recent = ids("bible").slice(0, 10);
  let game = landOn(
    createClassic([{ name: "You" }, { name: "Mina", isBot: true }]),
    0,
    () => 0,
    recent,
  );
  assert.deepEqual(game.used, [game.question.id]);
  game = answerClassic(game, game.question.correct, 0);
  const saved = JSON.parse(
    JSON.stringify({ version: MATCH_VERSION, mode: "random", game }),
  );
  // Nothing of the ring is written with the match.
  assert.deepEqual(saved.game.used, [game.question.id]);
  assert.deepEqual(
    Object.keys(saved.game).sort(),
    Object.keys(createClassic([{ name: "You" }])).sort(),
  );
  const back = restoreMatch(saved);
  assert.deepEqual(back.game.used, game.used);
  assert.equal(back.game.players[0].correct, 1);
  // A version 1 pass-and-play save, from before there was a ring.
  const old = createGame([{ name: "Mina" }, { name: "Mary" }], () => 0.5);
  const restored = restoreMatch({
    version: 1,
    mode: "friends",
    game: { ...old, phase: "question", question: questions[0] },
  });
  assert.equal(restored.game.question.id, questions[0].id);
  assert.deepEqual(restored.game.used, []);
});
