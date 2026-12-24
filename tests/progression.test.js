import test from "node:test";
import assert from "node:assert/strict";
import {
  createGame,
  scoreAnswer,
  recordAnswer,
  revealAnswers,
  answerQuestion,
  nextTurn,
  matchLength,
  planBotAnswer,
  normalizeSettings,
  TIMEOUT,
} from "../src/engine.ts";
import { restoreMatch, MATCH_VERSION } from "../src/session.ts";
import {
  migrateStats,
  levelInfo,
  recordCorrect,
  recordMatch,
  masteryFor,
  xpForLevel,
} from "../src/progress.ts";
import { questions } from "../src/data.ts";

const q = questions[0];
const timed = normalizeSettings({ tier: "medium" });

test("scoring rewards streaks with a combo and fast answers with a capped speed bonus", () => {
  assert.equal(scoreAnswer({ correct: false, streak: 4, settings: timed }), 0);
  assert.equal(scoreAnswer({ correct: true, streak: 0, settings: timed }), 100);
  assert.equal(scoreAnswer({ correct: true, streak: 2, settings: timed }), 150);
  assert.equal(scoreAnswer({ correct: true, streak: 4, settings: timed }), 200);
  assert.equal(
    scoreAnswer({ correct: true, streak: 0, msLeft: 20000, settings: timed }),
    150,
  );
  assert.equal(
    scoreAnswer({ correct: true, streak: 0, msLeft: 99999, settings: timed }),
    150,
  );
  assert.equal(
    scoreAnswer({ correct: true, streak: 0, msLeft: 10000, settings: timed }),
    125,
  );
  const relaxed = normalizeSettings({ timed: false });
  assert.equal(
    scoreAnswer({ correct: true, streak: 0, msLeft: 20000, settings: relaxed }),
    100,
  );
  assert.equal(
    scoreAnswer({
      correct: true,
      streak: 9,
      settings: { ...relaxed, combo: false },
    }),
    100,
  );
});

test("easy play is always relaxed and settings fall back to safe defaults", () => {
  assert.deepEqual(
    [
      normalizeSettings({ tier: "easy", timed: true }).timed,
      normalizeSettings({ tier: "easy" }).seconds,
    ],
    [false, 0],
  );
  assert.equal(normalizeSettings({ tier: "hard" }).seconds, 15);
  assert.equal(normalizeSettings({ questions: 7 }).questions, 10);
  assert.equal(normalizeSettings({ tier: "bogus" }).tier, "medium");
  assert.equal(
    normalizeSettings({ tier: "scholar" }).tier,
    "hard",
    "old tier names carry forward",
  );
});

test("a simultaneous round scores every player at once and timeouts break streaks", () => {
  let game = createGame(
    [
      { name: "Kero" },
      { name: "Mina", isBot: true },
      { name: "Mariam", isBot: true },
    ],
    Math.random,
    { structure: "simultaneous", settings: { questions: 5 } },
  );
  assert.equal(matchLength(game), 5);
  game = {
    ...game,
    phase: "question",
    question: q,
    players: game.players.map((p) => ({ ...p, streak: 2 })),
  };
  game = recordAnswer(game, 1, q.correct, 5000);
  assert.equal(recordAnswer(game, 1, 0), game, "A player cannot answer twice");
  game = recordAnswer(game, 0, q.correct, 20000);
  assert.equal(
    game.phase,
    "question",
    "Simultaneous rounds stay open until revealed",
  );
  game = revealAnswers(game);
  assert.equal(game.phase, "reveal");
  assert.equal(
    game.players[0].score,
    200,
    "×1.5 combo plus the full speed bonus",
  );
  assert.equal(game.players[0].streak, 3);
  assert.equal(game.players[2].score, 0);
  assert.equal(
    game.players[2].streak,
    0,
    "Not answering in time ends the streak",
  );
  assert.equal(game.answers[2].choice, TIMEOUT);
  assert.equal(
    game.selected,
    q.correct,
    "selected mirrors the human player's pick",
  );
  for (let i = 0; i < 5; i++) game = nextTurn({ ...game, phase: "reveal" });
  assert.equal(game.phase, "finished");
});

test("turn-based answers score only the active player and accept a timeout", () => {
  let game = createGame([{ name: "A" }, { name: "B" }]);
  game = { ...game, phase: "question", question: q };
  game = answerQuestion(game, TIMEOUT);
  assert.equal(game.phase, "reveal");
  assert.equal(game.selected, TIMEOUT);
  assert.equal(game.players[0].score, 0);
  assert.deepEqual(Object.keys(game.answers), ["0"]);
});

test("practice bots plan a valid pick within the question window", () => {
  const settings = normalizeSettings({ tier: "hard" });
  for (let i = 0; i < 50; i++) {
    const plan = planBotAnswer(q, settings);
    assert.ok(plan.choice >= 0 && plan.choice <= 3);
    assert.ok(plan.delay >= 1800 && plan.delay < settings.seconds * 1000);
  }
  assert.equal(planBotAnswer(q, settings, () => 0).choice, q.correct);
  assert.notEqual(planBotAnswer(q, settings, () => 0.99).choice, q.correct);
});

test("version 1 saves migrate to version 2 with legacy flat scoring", () => {
  const v1Game = {
    players: [
      {
        name: "Kero",
        kind: "lion",
        isBot: false,
        score: 200,
        badges: ["bible"],
      },
      { name: "Mina", kind: "ox", isBot: true, score: 100, badges: [] },
    ],
    turn: 3,
    phase: "reveal",
    used: [q.id],
    question: q,
    selected: q.correct,
  };
  const restored = restoreMatch({ version: 1, mode: "random", game: v1Game });
  assert.ok(restored);
  assert.equal(restored.game.structure, "turns");
  assert.equal(restored.game.settings.combo, false);
  assert.equal(restored.game.settings.timed, false);
  assert.deepEqual(
    restored.game.players.map((p) => p.correct),
    [2, 1],
  );
  assert.equal(restored.game.selected, q.correct);
  assert.equal(
    restoreMatch({
      version: 1,
      mode: "random",
      game: { ...v1Game, players: [{ ...v1Game.players[0], score: 150 }] },
    }),
    null,
    "v1 scores were always multiples of 100",
  );
});

test("version 2 saves round-trip and reject tampering", () => {
  let game = createGame(
    [{ name: "Kero" }, { name: "Mina", isBot: true }],
    Math.random,
    {
      structure: "simultaneous",
    },
  );
  game = { ...game, phase: "question", question: q, used: [q.id] };
  game = recordAnswer(game, 1, 2, 4000);
  const saved = JSON.parse(
    JSON.stringify({ version: MATCH_VERSION, mode: "random", game }),
  );
  const restored = restoreMatch(saved);
  assert.equal(restored.game.structure, "simultaneous");
  assert.deepEqual(restored.game.answers, { 1: { choice: 2, msLeft: 4000 } });
  assert.equal(
    restoreMatch({
      ...saved,
      game: { ...saved.game, phase: "reveal", selected: 9 },
    }),
    null,
  );
  assert.equal(
    restoreMatch({
      ...saved,
      game: {
        ...saved.game,
        players: [{ ...saved.game.players[0], correct: 99 }],
      },
    }),
    null,
  );
  assert.equal(
    restoreMatch({
      ...saved,
      game: { ...saved.game, answers: { 7: { choice: 1 } } },
    }),
    null,
  );
});

test("stats migrate from version 1 and progress through levels and mastery", () => {
  const migrated = migrateStats({
    games: 2,
    correct: 4,
    badges: ["bible", "nope"],
  });
  assert.equal(migrated.version, 2);
  assert.deepEqual(migrated.badges, ["bible"]);
  assert.equal(migrated.xp, 4 * 10 + 2 * 25);
  assert.deepEqual(migrated.categoryCorrect, { bible: 1 });
  assert.deepEqual(migrateStats(migrated), migrated, "v2 records are stable");
  assert.equal(migrateStats("garbage").games, 0);

  assert.deepEqual(
    [xpForLevel(1), xpForLevel(2), xpForLevel(3)],
    [0, 100, 300],
  );
  assert.equal(levelInfo(0).level, 1);
  assert.equal(levelInfo(99).level, 1);
  assert.equal(levelInfo(100).level, 2);
  assert.equal(levelInfo(350).level, 3);

  let stats = migrated;
  let unlocked = null;
  for (let i = 0; i < 4; i++) {
    const result = recordCorrect(stats, "bible", i + 1);
    stats = result.stats;
    unlocked ||= result.newMastery;
  }
  assert.equal(stats.categoryCorrect.bible, 5);
  assert.equal(unlocked?.id, "bronze");
  assert.equal(masteryFor(15).id, "silver");
  const first = recordCorrect(stats, "saints", 1);
  assert.equal(first.newBadge, true);
  assert.equal(recordMatch(stats, { won: true }).gained, 50);
});

test("the daily challenge deals the same five questions for a date and tracks a streak", async () => {
  const { dailyPlan, recordDaily, dailyStatus, spotlight } =
    await import("../src/daily.ts");
  const day = new Date(2026, 10, 7);
  const plan = dailyPlan(day);
  assert.equal(plan.length, 5);
  assert.deepEqual(
    dailyPlan(new Date(2026, 10, 7, 21, 30)),
    plan,
    "same plan all day",
  );
  assert.notDeepEqual(dailyPlan(new Date(2026, 10, 8)), plan);
  const cats = plan.map((id) => questions.find((q) => q.id === id).category);
  assert.equal(new Set(cats).size, 5, "five different categories");
  assert.ok(spotlight(day).id);

  let stats = migrateStats(null);
  const play = (date) =>
    (stats = recordDaily(
      stats,
      { correct: 4, total: 5, score: 500 },
      date,
    ).stats);
  play(day);
  assert.equal(stats.daily.streak, 1);
  assert.equal(stats.xp, 30);
  assert.equal(
    recordDaily(stats, { correct: 5, total: 5, score: 900 }, day).stats,
    stats,
    "one attempt a day",
  );
  play(new Date(2026, 10, 8));
  assert.equal(stats.daily.streak, 2);
  // Missing a day without a freeze resets the streak.
  play(new Date(2026, 10, 10));
  assert.equal(stats.daily.streak, 1);
  // A seven-day run earns a freeze, which covers one missed day.
  for (let i = 11; i <= 16; i++) play(new Date(2026, 10, i));
  assert.equal(stats.daily.streak, 7);
  assert.equal(stats.daily.freezes, 1);
  const status = dailyStatus(stats, new Date(2026, 10, 18));
  assert.equal(
    status.streak,
    7,
    "a saved freeze keeps the streak alive through one missed day",
  );
  const covered = recordDaily(
    stats,
    { correct: 3, total: 5, score: 300 },
    new Date(2026, 10, 18),
  );
  assert.equal(covered.usedFreeze, true);
  assert.equal(covered.stats.daily.streak, 8);
  assert.equal(covered.stats.daily.freezes, 0);
  assert.equal(dailyStatus(covered.stats, new Date(2026, 10, 25)).streak, 0);
});

test("a last-played date ahead of today never freezes the streak", async () => {
  const { recordDaily, dailyStatus } = await import("../src/daily.ts");
  const result = { correct: 4, total: 5, score: 500 };
  const today = new Date(2026, 10, 10, 9, 30);
  // One daily was played with the clock a fortnight ahead.
  const ahead = recordDaily(
    recordDaily(migrateStats(null), result, new Date(2026, 10, 23)).stats,
    result,
    new Date(2026, 10, 24),
  ).stats;
  assert.equal(ahead.daily.lastDate, "2026-11-24");
  let stats = recordDaily(ahead, result, today, today).stats;
  assert.equal(stats.daily.lastDate, "2026-11-10", "today takes over");
  assert.equal(stats.daily.streak, 1);
  assert.equal(dailyStatus(stats, today).streak, 1);
  const tomorrow = new Date(2026, 10, 11, 8);
  stats = recordDaily(stats, result, tomorrow, tomorrow).stats;
  assert.equal(stats.daily.streak, 2, "and the streak grows again");
  assert.equal(stats.daily.best, 2);
  assert.deepEqual(Object.keys(stats.daily.results).sort(), [
    "2026-11-10",
    "2026-11-11",
    "2026-11-23",
    "2026-11-24",
  ]);
  // The same when an earlier day's five is finished late.
  const late = recordDaily(ahead, result, new Date(2026, 10, 9), today).stats;
  assert.equal(late.daily.lastDate, "2026-11-09");
  assert.equal(late.daily.streak, 1);
});

test("saved stats drop dates that name no real day and keep the rest", () => {
  const saved = {
    version: 2,
    games: 12,
    wins: 5,
    correct: 140,
    badges: ["bible"],
    xp: 2520,
    bestStreak: 7,
    categoryCorrect: { bible: 26 },
    daily: {
      lastDate: "9999-99-99",
      streak: 4,
      best: 9,
      freezes: 1,
      results: {
        "2026-11-09": { correct: 4, total: 5, score: 500 },
        "2026-02-30": { correct: 5, total: 5, score: 900 },
        "9999-99-99": { correct: 5, total: 5, score: 900 },
      },
    },
  };
  const stats = migrateStats(saved);
  assert.equal(stats.daily.lastDate, null);
  assert.deepEqual(Object.keys(stats.daily.results), ["2026-11-09"]);
  assert.deepEqual(
    [stats.games, stats.wins, stats.correct, stats.xp, stats.bestStreak],
    [12, 5, 140, 2520, 7],
  );
  assert.deepEqual([stats.daily.best, stats.daily.freezes], [9, 1]);
  assert.deepEqual(stats.badges, ["bible"]);
  // A real date is kept as it is.
  assert.equal(
    migrateStats({
      ...saved,
      daily: { ...saved.daily, lastDate: "2026-11-09" },
    }).daily.lastDate,
    "2026-11-09",
  );
});

test("a freeze is only spent on a streak that is still alive", async () => {
  const { recordDaily, dailyStatus } = await import("../src/daily.ts");
  const result = { correct: 4, total: 5, score: 500 };
  const base = migrateStats(null);
  // Played on the 5th with one freeze saved; the 6th was missed.
  const stats = {
    ...base,
    daily: { ...base.daily, lastDate: "2026-11-05", streak: 4, freezes: 1 },
  };
  const seventh = new Date(2026, 10, 7);
  // Finished the same day, or the morning after: the freeze covers the gap.
  for (const now of [new Date(2026, 10, 7, 20), new Date(2026, 10, 8, 9)]) {
    const kept = recordDaily(stats, result, seventh, now);
    assert.equal(kept.usedFreeze, true);
    assert.deepEqual(
      [kept.stats.daily.streak, kept.stats.daily.freezes],
      [5, 0],
    );
    assert.equal(dailyStatus(kept.stats, now).streak, 5);
  }
  // Finished later than that, the streak has already ended: nothing to save.
  for (const [now, shown] of [
    [new Date(2026, 10, 9, 9), 1],
    [new Date(2026, 10, 12, 9), 0],
  ]) {
    const lapsed = recordDaily(stats, result, seventh, now);
    assert.equal(lapsed.usedFreeze, false);
    assert.equal(lapsed.earnedFreeze, false);
    assert.equal(lapsed.stats.daily.freezes, 1, "the freeze is kept");
    assert.equal(lapsed.stats.daily.streak, 1, "a new streak, from that day");
    assert.deepEqual(lapsed.stats.daily.results["2026-11-07"], result);
    // Two days on, the kept freeze still holds the new one-day streak.
    assert.equal(dailyStatus(lapsed.stats, now).streak, shown);
  }
});

test("a saved match baseline is checked on load and dropped when damaged", async () => {
  const { restoreMeta } = await import("../src/session.ts");
  const good = {
    xpStart: 300,
    badgesStart: ["bible"],
    categoryStart: { bible: 4 },
  };
  assert.deepEqual(restoreMeta(good), good);
  const outcome = { usedFreeze: true, earnedFreeze: false };
  assert.deepEqual(restoreMeta({ ...good, dailyOutcome: outcome }), {
    ...good,
    dailyOutcome: outcome,
  });
  for (const damaged of [
    null,
    undefined,
    {},
    [],
    "meta",
    7,
    { ...good, xpStart: "300" },
    { ...good, xpStart: -1 },
    { ...good, badgesStart: "bible" },
    { ...good, badgesStart: undefined },
    { ...good, categoryStart: null },
    { ...good, categoryStart: [4] },
  ])
    assert.equal(restoreMeta(damaged), null, JSON.stringify(damaged));
  // Unknown entries are dropped; the rest is kept.
  assert.deepEqual(
    restoreMeta({
      xpStart: 300,
      badgesStart: ["bible", "made-up", 7, "bible"],
      categoryStart: { bible: 4, "made-up": 2, history: -1, saints: "3" },
      dailyOutcome: { usedFreeze: "yes" },
      extra: true,
    }),
    good,
  );
});

test("a daily finished late counts for the day it was dealt", async () => {
  const { playedOn, recordDaily, dailyStatus } =
    await import("../src/daily.ts");
  const { dateFromKey, dayKey } = await import("../src/calendar.ts");
  const now = new Date(2026, 10, 10, 9, 30);
  assert.equal(dayKey(playedOn("2026-11-09", now)), "2026-11-09");
  assert.equal(dayKey(playedOn("2026-11-10", now)), "2026-11-10");
  assert.equal(dayKey(playedOn(null, now)), "2026-11-10");
  assert.equal(dayKey(playedOn("2026-13-45", now)), "2026-11-10");
  assert.equal(
    dayKey(playedOn("2026-11-12", now)),
    "2026-11-10",
    "a date still to come counts as today",
  );
  assert.equal(dateFromKey("2026-02-30"), null);

  const result = { correct: 4, total: 5, score: 500 };
  let stats = recordDaily(
    migrateStats(null),
    result,
    new Date(2026, 10, 8),
  ).stats;
  // Yesterday's five, finished this morning: yesterday's streak, today still open.
  stats = recordDaily(stats, result, playedOn("2026-11-09", now)).stats;
  assert.deepEqual(Object.keys(stats.daily.results).sort(), [
    "2026-11-08",
    "2026-11-09",
  ]);
  assert.equal(stats.daily.lastDate, "2026-11-09");
  assert.equal(stats.daily.streak, 2);
  assert.equal(dailyStatus(stats, now).done, false);
  stats = recordDaily(stats, result, now).stats;
  assert.equal(stats.daily.streak, 3);
  // A day before the last one on record keeps its result and leaves the streak alone.
  const late = recordDaily(stats, result, new Date(2026, 10, 5), now);
  assert.deepEqual(late.stats.daily.results["2026-11-05"], result);
  assert.equal(late.stats.daily.lastDate, "2026-11-10");
  assert.equal(late.stats.daily.streak, 3);
  assert.equal(late.stats.xp, stats.xp + 30);
  assert.deepEqual([late.usedFreeze, late.earnedFreeze], [false, false]);
});

test("the last seven days line up with their daily results, today last", async () => {
  const { dailyWeek } = await import("../src/daily.ts");
  const { dayKey } = await import("../src/calendar.ts");
  const stats = migrateStats(null);
  stats.daily.results = {
    "2027-03-01": { correct: 5, total: 5, score: 700 },
    "2027-02-27": { correct: 2, total: 5, score: 200 },
    // Older than a week: not on the strip.
    "2027-02-20": { correct: 4, total: 5, score: 400 },
  };
  // 3 March 2027, across the end of February.
  const week = dailyWeek(stats, new Date(2027, 2, 3, 22, 15));
  assert.deepEqual(
    week.map((d) => d.key),
    [
      "2027-02-25",
      "2027-02-26",
      "2027-02-27",
      "2027-02-28",
      "2027-03-01",
      "2027-03-02",
      "2027-03-03",
    ],
  );
  assert.deepEqual(
    week.map((d) => d.result?.correct ?? null),
    [null, null, 2, null, 5, null, null],
  );
  assert.deepEqual(
    week.map((d) => d.today),
    [false, false, false, false, false, false, true],
  );
  assert.deepEqual(
    week.map((d) => dayKey(d.date)),
    week.map((d) => d.key),
  );
  assert.equal(dailyWeek(migrateStats(null)).length, 7);
});

test("question plans survive save and restore and must reference real questions", () => {
  const plan = [
    questions[0].id,
    questions[2].id,
    questions[4].id,
    questions[6].id,
    questions[8].id,
  ];
  const game = createGame([{ name: "Kero" }], Math.random, {
    structure: "simultaneous",
    settings: { questions: 5, plan, daily: "2026-11-07" },
  });
  const saved = JSON.parse(
    JSON.stringify({ version: MATCH_VERSION, mode: "daily", game }),
  );
  assert.deepEqual(restoreMatch(saved).game.settings.plan, plan);
  assert.equal(restoreMatch(saved).game.settings.daily, "2026-11-07");
  assert.equal(
    restoreMatch({
      ...saved,
      game: {
        ...saved.game,
        settings: { ...saved.game.settings, plan: ["nope-1"] },
      },
    }),
    null,
  );
});

test("only real addresses become About links", async () => {
  const { PRIVACY_URL, SUPPORT_URL, isLink } =
    await import("../src/appInfo.ts");
  assert.equal(isLink("TODO_PRIVACY_URL"), false);
  assert.equal(isLink(""), false);
  assert.equal(isLink("https://"), false);
  assert.equal(isLink("javascript:alert(1)"), false);
  assert.equal(isLink("https://example.org/privacy"), true);
  assert.equal(isLink("mailto:help@example.org"), true);
  // Until the store listing has real pages, neither link is shown.
  for (const url of [PRIVACY_URL, SUPPORT_URL])
    if (url.startsWith("TODO_")) assert.equal(isLink(url), false);
});
