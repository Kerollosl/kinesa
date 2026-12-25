import assert from "node:assert/strict";
import test from "node:test";
import { seeded } from "../src/daily.ts";
import {
  LIGHTNING_MS,
  LIGHTNING_PENALTY_MS,
  createLightning,
  reduceLightning,
} from "../src/arcade/lightning/lightning.ts";
import {
  WHO_ROUND,
  createWho,
  quoteQuestion,
  quotes,
  reduceWho,
} from "../src/arcade/who/who.ts";
import {
  TIMELINE_LIVES,
  TIMELINE_PLACES,
  createTimeline,
  events,
  gapFor,
  reduceTimeline,
} from "../src/arcade/timeline/timeline.ts";

// ---- Lightning ----
const right = (game) => game.deck[game.index].correct;
const wrong = (game) => (right(game) + 1) % 4;

test("lightning: a right answer scores and leaves the clock alone", () => {
  let game = createLightning(seeded("l"));
  game = reduceLightning(game, { type: "tick", ms: 1000 });
  game = reduceLightning(game, { type: "answer", choice: right(game) });
  assert.equal(game.score, 1);
  assert.equal(game.left, LIGHTNING_MS - 1000);
  // The clock is stopped during the reveal.
  assert.equal(reduceLightning(game, { type: "tick", ms: 5000 }), game);
  assert.equal(reduceLightning(game, { type: "next" }).phase, "question");
});

test("lightning: a wrong answer costs three seconds and is kept to review", () => {
  let game = createLightning(seeded("l"));
  const missed = game.deck[0];
  game = reduceLightning(game, { type: "answer", choice: wrong(game) });
  assert.equal(game.left, LIGHTNING_MS - LIGHTNING_PENALTY_MS);
  assert.deepEqual(game.missed, [missed]);
  assert.equal(game.score, 0);
});

test("lightning: time runs out on the tick or on the penalty", () => {
  const game = createLightning(seeded("l"));
  const out = reduceLightning(game, { type: "tick", ms: LIGHTNING_MS + 5 });
  assert.equal(out.phase, "finished");
  assert.equal(out.left, 0);
  let late = reduceLightning(game, { type: "tick", ms: LIGHTNING_MS - 100 });
  late = reduceLightning(late, { type: "answer", choice: wrong(late) });
  assert.equal(late.left, 0);
  assert.equal(late.phase, "reveal");
  assert.equal(reduceLightning(late, { type: "next" }).phase, "finished");
});

test("lightning: running out of questions ends the round", () => {
  let game = createLightning(seeded("l"));
  const total = game.deck.length;
  for (let i = 0; i < total; i++) {
    game = reduceLightning(game, { type: "answer", choice: right(game) });
    game = reduceLightning(game, { type: "next" });
  }
  assert.equal(game.phase, "finished");
  assert.equal(game.score, total);
});

// ---- Who Said It? ----
test("who: every quote becomes a question with its speaker as the answer", () => {
  for (const quote of quotes) {
    const q = quoteQuestion(quote, seeded(quote.id));
    assert.equal(q.answers.length, 4);
    assert.equal(q.answers[q.correct], quote.speaker);
  }
});

test("who: ten quotes, scored once each", () => {
  let game = createWho(seeded("w"));
  assert.equal(new Set(game.questions.map((q) => q.id)).size, WHO_ROUND);
  for (let i = 0; i < WHO_ROUND; i++) {
    const { correct } = game.questions[i];
    game = reduceWho(game, {
      type: "answer",
      choice: i === 4 ? (correct + 1) % 4 : correct,
    });
    assert.equal(reduceWho(game, { type: "answer", choice: correct }), game);
    game = reduceWho(game, { type: "next" });
  }
  assert.equal(game.phase, "finished");
  assert.equal(game.score, WHO_ROUND - 1);
  assert.equal(game.streak, 5);
  assert.equal(game.missed.length, 1);
  assert.equal(reduceWho(game, { type: "next" }), game);
});

// ---- Timeline ----
const sorted = (line) =>
  line.every((e, i) => !i || line[i - 1].order < e.order);

test("timeline: the content is one strict order", () => {
  assert.ok(sorted(events));
});

test("timeline: right gaps place every event and keep all lives", () => {
  let game = createTimeline(seeded("t"));
  for (let i = 0; i < TIMELINE_PLACES; i++) {
    assert.equal(game.phase, "play");
    game = reduceTimeline(game, {
      type: "place",
      gap: gapFor(game.line, game.deck[0]),
    });
    assert.ok(sorted(game.line));
  }
  assert.equal(game.phase, "finished");
  assert.equal(game.score, TIMELINE_PLACES);
  assert.equal(game.lives, TIMELINE_LIVES);
});

test("timeline: a wrong gap costs a life but the event lands where it belongs", () => {
  let game = createTimeline(seeded("t"));
  for (let i = 0; i < TIMELINE_LIVES; i++) {
    const at = gapFor(game.line, game.deck[0]);
    game = reduceTimeline(game, { type: "place", gap: at ? 0 : 1 });
    assert.equal(game.last.right, false);
    assert.ok(sorted(game.line));
  }
  assert.equal(game.lives, 0);
  assert.equal(game.phase, "finished");
  assert.equal(game.score, 0);
  assert.equal(reduceTimeline(game, { type: "place", gap: 0 }), game);
});

test("timeline: a gap that does not exist changes nothing", () => {
  const game = createTimeline(seeded("t"));
  for (const gap of [-1, 2, 0.5, NaN])
    assert.equal(reduceTimeline(game, { type: "place", gap }), game);
});
