import test from "node:test";
import assert from "node:assert/strict";
import {
  MISSED_LIMIT,
  TIMEOUT,
  answerQuestion,
  createGame,
  nextTurn,
  recordAnswer,
  revealAnswers,
} from "../src/engine.ts";
import {
  answerClassic,
  createClassic,
  landOn,
  nextStep,
  playBotTurn,
} from "../src/classic.ts";
import { MATCH_VERSION, restoreMatch } from "../src/session.ts";
import { questions } from "../src/data.ts";

const wrongFor = (q) => (q.correct + 1) % 4;
const roundTrip = (game, mode = "random", version = MATCH_VERSION) =>
  restoreMatch(JSON.parse(JSON.stringify({ version, mode, game })));

test("classic games remember the questions a person missed, not a bot's", () => {
  let g = createClassic([{ name: "You" }, { name: "Mina", isBot: true }]);
  assert.deepEqual(g.missed, []);
  g = landOn(g, 0, () => 0);
  const first = g.question;
  g = answerClassic(g, first.correct, 0);
  assert.deepEqual(g.missed, [], "a right answer is not missed");
  g = landOn(nextStep(g), 1, () => 0);
  const second = g.question;
  g = answerClassic(g, wrongFor(second), 0);
  assert.deepEqual(g.missed, [second.id]);
  // The bot's whole turn, wrong answers included, adds nothing.
  for (let n = 0; n < 30; n++) {
    const bot = playBotTurn({ ...g, turn: 1 }, () => (n * 37 + 11) / 1117);
    assert.deepEqual(bot.missed, [second.id]);
  }
  g = { ...g, phase: "spin", turn: 0 };
  g = landOn(g, 2, () => 0);
  const third = g.question;
  g = answerClassic(g, TIMEOUT, 0);
  assert.deepEqual(g.missed, [second.id, third.id], "time running out counts");
});

test("quick rounds and pass-and-play remember misses the same way", () => {
  const q = questions[0];
  let g = createGame(
    [{ name: "You" }, { name: "Mina", isBot: true }],
    () => 0.5,
    { structure: "simultaneous" },
  );
  assert.deepEqual(g.missed, []);
  g = { ...g, phase: "question", question: q };
  // You are right, the bot is wrong: nothing to review.
  const fine = revealAnswers(
    recordAnswer(recordAnswer(g, 0, q.correct), 1, wrongFor(q)),
  );
  assert.deepEqual(fine.missed, []);
  // You are wrong (or never answer), whatever the bot does.
  assert.deepEqual(
    revealAnswers(recordAnswer(recordAnswer(g, 0, wrongFor(q)), 1, q.correct))
      .missed,
    [q.id],
  );
  assert.deepEqual(revealAnswers(g).missed, [q.id]);
  // The same question missed again is listed once, and the list carries on.
  let again = nextTurn(revealAnswers(g));
  assert.deepEqual(again.missed, [q.id]);
  again = revealAnswers({ ...again, phase: "question", question: q });
  assert.deepEqual(again.missed, [q.id]);
  const other = questions[1];
  again = revealAnswers({
    ...nextTurn(again),
    phase: "question",
    question: other,
  });
  assert.deepEqual(again.missed, [q.id, other.id]);

  let friends = createGame([{ name: "Mina" }, { name: "Mary" }], () => 0.5);
  friends = { ...friends, phase: "question", question: q };
  assert.deepEqual(answerQuestion(friends, wrongFor(q)).missed, [q.id]);
  assert.deepEqual(answerQuestion(friends, q.correct).missed, []);
});

test("a saved game keeps its misses, and tampering is cleaned on load", () => {
  let g = createClassic([{ name: "You" }, { name: "Mina", isBot: true }]);
  g = landOn(g, 3, () => 0);
  const asked = g.question;
  g = answerClassic(g, wrongFor(asked), 0);
  assert.deepEqual(roundTrip(g).game.missed, [asked.id]);
  const other = questions.find((q) => q.id !== asked.id).id;
  const load = (missed) => roundTrip({ ...g, missed }).game.missed;
  assert.deepEqual(load("nope"), []);
  assert.deepEqual(load({ 0: asked.id }), []);
  assert.deepEqual(load([asked.id, "made-up", 7, null, asked.id, other]), [
    asked.id,
    other,
  ]);
  const flood = Array.from({ length: 500 }, (_, i) => questions[i % 100].id);
  assert.equal(load(flood).length, MISSED_LIMIT);

  const quick = createGame([{ name: "You" }], () => 0.5, {
    structure: "simultaneous",
  });
  const open = revealAnswers({
    ...quick,
    phase: "question",
    question: questions[4],
    used: [questions[4].id],
  });
  assert.deepEqual(roundTrip(open).game.missed, [questions[4].id]);
});

test("saves from before the review still load and play to the end", () => {
  // A version 2 classic game as it was saved before `missed` existed.
  let classic = createClassic(
    [{ name: "You" }, { name: "Mina", isBot: true }],
    () => 0.5,
    { settings: { length: "quick" } },
  );
  classic = landOn({ ...classic, round: 8 }, 0, () => 0);
  delete classic.missed;
  let back = roundTrip(classic).game;
  assert.deepEqual(back.missed, []);
  assert.equal(back.question.id, classic.question.id);
  back = answerClassic(back, wrongFor(back.question), 0);
  assert.deepEqual(back.missed, [classic.question.id]);
  back = nextStep(back, () => 0.99);
  assert.equal(back.phase, "rival");
  back = nextStep(back);
  assert.equal(back.phase, "finished");
  assert.deepEqual(back.missed, [classic.question.id]);

  // A version 1 pass-and-play game, two questions from the end.
  let old = createGame([{ name: "Mina" }, { name: "Mary" }], () => 0.5);
  delete old.missed;
  delete old.structure;
  delete old.settings;
  old = { ...old, turn: 4, phase: "question", question: questions[0] };
  let restored = roundTrip(old, "friends", 1).game;
  assert.deepEqual(restored.missed, []);
  restored = nextTurn(answerQuestion(restored, wrongFor(questions[0])));
  assert.equal(restored.phase, "spin");
  restored = { ...restored, phase: "question", question: questions[1] };
  restored = nextTurn(answerQuestion(restored, questions[1].correct));
  assert.equal(restored.phase, "finished");
  assert.deepEqual(restored.missed, [questions[0].id]);
});
