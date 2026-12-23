import { test, expect } from "@playwright/test";
import { createGame } from "../../src/engine.ts";
import { dailyPlan } from "../../src/daily.ts";
import { dayKey } from "../../src/calendar.ts";
import {
  answerRight,
  currentQuestion,
  questions,
  saved,
  seed,
  spinToQuestion,
} from "./helpers.js";

test("a category opens a short card and plays ten of its questions", async ({
  page,
}) => {
  await page.goto("/#categories");
  await page.getByRole("button", { name: /Feasts & Fasts/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading")).toHaveText("Feasts & Fasts");
  await dialog.getByRole("button", { name: /Play 10 questions/ }).click();
  await expect(page.locator(".qv-label")).toHaveText(/Feasts & Fasts/i);
  await expect(page.locator(".chips .chip")).toHaveCount(4);
  const q = await currentQuestion(page);
  expect(q.category).toBe("feasts");
  await answerRight(page);
  await expect(page.locator(".sheet h2")).toHaveText("Correct!");
  await expect(
    page.getByRole("button", { name: /Next question/ }),
  ).toBeVisible();
});

test("a new round starts with a question you have not just seen", async ({
  page,
}) => {
  const feasts = questions.filter((q) => q.category === "feasts");
  const fresh = feasts[7];
  await page.addInitScript(
    (ids) => {
      if (!localStorage.getItem("kinesa-seen"))
        localStorage.setItem(
          "kinesa-seen",
          JSON.stringify({ version: 1, ids }),
        );
    },
    feasts.filter((q) => q !== fresh).map((q) => q.id),
  );
  await page.goto("/#categories");
  await page.getByRole("button", { name: /Feasts & Fasts/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Play 10 questions/ })
    .click();
  expect((await currentQuestion(page)).id).toBe(fresh.id);
  const ring = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("kinesa-seen")),
  );
  expect(ring.version).toBe(1);
  expect(ring.ids.at(-1)).toBe(fresh.id);
  expect(ring.ids).toHaveLength(feasts.length);
  // The ring is its own record: the saved game lists only its own questions.
  expect((await saved(page)).match.game.used).toEqual([fresh.id]);
});

test("Play remembers each question it shows", async ({ page }) => {
  await page.goto("/");
  expect(
    await page.evaluate(() => localStorage.getItem("kinesa-seen")),
  ).toBeNull();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await spinToQuestion(page);
  const first = await answerRight(page);
  await page.getByRole("button", { name: "Spin again" }).click();
  await spinToQuestion(page);
  const second = await currentQuestion(page);
  const ring = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("kinesa-seen")),
  );
  expect(ring).toEqual({ version: 1, ids: [first.id, second.id] });
});

test("Today’s five plays once a day and then shows done", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /today’s five/i }).click();
  for (let i = 0; i < 5; i++) {
    await answerRight(page);
    await page
      .getByRole("button", { name: i === 4 ? "See results" : "Next question" })
      .click();
  }
  await expect(
    page.getByRole("heading", { name: "Perfect five!" }),
  ).toBeVisible();
  await expect(page.locator(".results-sub")).toHaveText("New five tomorrow.");
  await page.getByRole("button", { name: "Home" }).click();
  await expect(
    page.getByRole("button", { name: /Today’s five: done, 5 of 5/ }),
  ).toBeVisible();
  const { stats } = await saved(page);
  expect(stats.daily.streak).toBe(1);
});

test("a daily five left unfinished counts for its own day, not today", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2027, 2, 10, 12));
  const yesterday = new Date(2027, 2, 9);
  const game = createGame([{ name: "You" }], () => 0.5, {
    structure: "simultaneous",
    settings: {
      tier: "medium",
      questions: 5,
      plan: dailyPlan(yesterday),
      daily: dayKey(yesterday),
    },
  });
  await seed(page, game, "daily");
  await expect(page.locator(".resume-status")).toHaveText(
    "Earlier five · 1 of 5",
  );
  await page.getByRole("button", { name: /Continue/ }).click();
  for (let i = 0; i < 5; i++) {
    await answerRight(page);
    await page
      .getByRole("button", { name: i === 4 ? "See results" : "Next question" })
      .click();
  }
  await expect(
    page.getByRole("heading", { name: "Perfect five!" }),
  ).toBeVisible();
  await expect(page.locator(".results-sub")).toHaveText(
    "Today’s five is ready.",
  );
  const { stats } = await saved(page);
  expect(Object.keys(stats.daily.results)).toEqual(["2027-03-09"]);
  expect(stats.daily.lastDate).toBe("2027-03-09");
  await page.getByRole("button", { name: "Home" }).click();
  await expect(
    page.getByRole("button", { name: "Play today’s five" }),
  ).toBeVisible();
});

test("Home counts down to the next feast across the Coptic leap day", async ({
  page,
}) => {
  // 6 Nasie 1743: Nayrouz is the next day.
  await page.clock.setFixedTime(new Date(2027, 8, 11, 12));
  await page.goto("/");
  await expect(page.locator(".home-day")).toHaveText(
    "6 Nasie 1743 AM · Nayrouz tomorrow",
  );
});

test("Trophies show real progress and survive a refresh", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "kinesa-stats",
      JSON.stringify({
        version: 2,
        games: 3,
        wins: 2,
        correct: 12,
        badges: ["bible"],
        xp: 180,
        bestStreak: 4,
        categoryCorrect: { bible: 6 },
        daily: { lastDate: null, streak: 0, best: 0, freezes: 0, results: {} },
      }),
    ),
  );
  await page.goto("/#collection");
  await expect(page.getByRole("heading", { name: "Trophies" })).toBeVisible();
  await expect(page.locator(".stat-grid")).toContainText("2Wins");
  await expect(page.locator(".medal-list li").first()).toContainText("Bronze");
  await page.reload();
  await expect(page.locator(".level-card")).toContainText("Level 2");
});

test("placeholder privacy and support links stay hidden", async ({ page }) => {
  await page.goto("/#collection");
  await expect(page.locator(".fine.about")).toContainText("Coptic Trivia");
  await expect(page.locator("a[href*='TODO']")).toHaveCount(0);
  await page.getByRole("button", { name: "Settings" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".fine")).toContainText("Coptic Trivia");
  await expect(dialog.getByRole("link")).toHaveCount(0);
});

test("Settings save level and length, and the next game uses them", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Your name").fill("Kiro");
  await dialog.getByRole("radio", { name: /^Hard/ }).check();
  await dialog.getByRole("radio", { name: /^Quick/ }).check();
  await dialog.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  const { match } = await saved(page);
  expect(match.game.settings.tier).toBe("hard");
  expect(match.game.settings.length).toBe("quick");
  expect(match.game.players[0].name).toBe("Kiro");
  await expect(page.locator(".round-tag")).toHaveText("Round 1 of 8");
});

test("friends setup is just names and clears the retired room preview", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("kinesa-room-preview", "{}"),
  );
  await page.goto("/");
  await page.getByRole("button", { name: /Friends/ }).click();
  await expect(
    page.getByRole("heading", { name: "Who’s playing?" }),
  ).toBeVisible();
  await expect(page.getByText(/room code/i)).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("kinesa-room-preview")),
  ).toBeNull();
  for (let i = 0; i < 2; i++)
    await page.getByRole("button", { name: /Add player/ }).click();
  await expect(page.getByRole("button", { name: /Add player/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Remove player 4" }).click();
  await expect(page.locator(".lobby-row")).toHaveCount(3);
});
