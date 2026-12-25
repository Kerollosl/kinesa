import { test, expect } from "@playwright/test";
import { events } from "../../src/arcade/timeline/timeline.ts";
import { lettersOf, puzzles } from "../../src/arcade/emoji/emoji.ts";
import { quotes } from "../../src/arcade/who/who.ts";
import { lists } from "../../src/arcade/top/top.ts";
import { wordFor } from "../../src/arcade/word/word.ts";
import {
  answerRight,
  answerWrong,
  check,
  currentQuestion,
  saved,
  scan,
  seed,
  vsBot,
} from "./helpers.js";

const arcade = async (page, id) => {
  await page.goto(`/#arcade/${id}`);
  await expect(page.locator(".arcade-play h1")).toBeFocused();
};
const press = (page, name) => page.getByRole("button", { name }).click();
const stored = (page, key) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

// ---- The page ----
test("the arcade opens every game and leads back", async ({ page }) => {
  await page.goto("/");
  const tabs = page.locator(".bottom-tabs button, .tabs button");
  await expect(tabs).toHaveText([
    ...["Home", "Arcade", "Trophies"],
    ...["Home", "Arcade", "Trophies"],
  ]);
  await press(page, "Arcade");
  await expect(page.getByRole("heading", { name: "Arcade" })).toBeFocused();
  for (const name of [
    "Emoji Guess",
    "Lightning",
    "Who Said It?",
    "Timeline",
    "Daily Word",
    "Quiz Board",
    "Top Answers",
  ]) {
    await page.locator(".arcade-tile", { hasText: name }).click();
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeFocused();
    await press(page, "Leave game");
    await expect(page.getByRole("heading", { name: "Arcade" })).toBeFocused();
  }
  await press(page, /Practice a category/);
  await expect(page.locator(".cat-tile")).toHaveCount(6);
  await expect(page.locator(".tabs button", { hasText: "Arcade" })).toHaveClass(
    "is-active",
  );
});

test("old links, unknown games and saves from before the arcade still work", async ({
  page,
}) => {
  const old = {
    version: 2,
    games: 3,
    wins: 1,
    correct: 20,
    badges: ["bible"],
    xp: 300,
    bestStreak: 4,
    categoryCorrect: { bible: 20 },
    daily: { lastDate: null, streak: 0, best: 2, freezes: 0, results: {} },
  };
  await page.addInitScript((value) => {
    if (!localStorage.getItem("kinesa-stats"))
      localStorage.setItem("kinesa-stats", JSON.stringify(value));
  }, old);
  await seed(page, vsBot({ phase: "spin" }));
  await expect(page.getByRole("button", { name: /Continue/ })).toBeVisible();
  await page.goto("/#categories");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Categories" })).toBeVisible();
  await page.goto("/#arcade/chess");
  await page.reload();
  await expect(page.getByRole("button", { name: /Continue/ })).toBeVisible();
  // One arcade answer adds to the old progress and leaves the match alone.
  await arcade(page, "who");
  await press(page, "Start");
  await whoAnswer(page, true);
  const { match, stats } = await saved(page);
  expect(match.game.phase).toBe("spin");
  expect(stats).toMatchObject({ correct: 21, games: 3, badges: ["bible"] });
  expect(stats.xp).toBeGreaterThan(300);
  await page.goto("/#home");
  await press(page, /Continue/);
  await expect(
    page.getByRole("button", { name: "Spin", exact: true }),
  ).toBeVisible();
});

// ---- Emoji Guess ----
test("Emoji Guess plays to the end by tap and by keyboard", async ({
  page,
}) => {
  await arcade(page, "emoji");
  await press(page, "Start");
  for (let i = 0; i < 5; i++) {
    const text = await page.locator(".emoji-card h1").textContent();
    const puzzle = puzzles.find((p) => text.endsWith(p.emoji));
    const letters = lettersOf(puzzle.answer);
    if (i === 4) await press(page, "Show answer");
    else if (i % 2) await page.keyboard.type(letters.toLowerCase());
    else {
      await press(page, "Hint (2)");
      await expect(page.locator(".letter-box.is-locked")).toHaveText(
        letters[0],
      );
      for (const letter of letters.slice(1))
        await page
          .locator(".tile:not(:disabled)", { hasText: letter })
          .first()
          .click();
    }
    await expect(page.locator(".sheet")).toContainText(puzzle.explanation);
    if (!i) await scan(page, "Emoji answer");
    await page.locator(".sheet .btn").click();
  }
  await expect(page.getByRole("heading", { name: "4 of 5" })).toBeFocused();
  await expect(page.getByText("New best!")).toBeVisible();
  await expect(page.getByText("Review 1 missed")).toBeVisible();
  await scan(page, "Emoji results");
  const { stats } = await saved(page);
  expect(stats.correct).toBe(4);
  expect(stats.arcade).toEqual({ emoji: 4 });
  await press(page, "Play again");
  await expect(page.locator(".emoji-card")).toBeVisible();
});

test("a wrong spelling can be taken back", async ({ page }) => {
  await arcade(page, "emoji");
  await press(page, "Start");
  const boxes = await page.locator(".letter-box").count();
  for (let i = 0; i < boxes; i++)
    await page.locator(".tile:not(:disabled)").first().click();
  await expect(page.getByText("Not quite. Tap a letter")).toBeVisible();
  await page.locator(".letter-box").first().click();
  await expect(page.locator(".letter-box.is-full")).toHaveCount(boxes - 1);
  await page.keyboard.press("Backspace");
  await expect(page.locator(".letter-box.is-full")).toHaveCount(boxes - 2);
});

// ---- Lightning ----
test("Lightning runs down, charges for a miss and keeps the best", async ({
  page,
}) => {
  await page.clock.install({ time: new Date(2027, 2, 10, 12) });
  await arcade(page, "lightning");
  await press(page, "Start");
  await page.clock.runFor(1000);
  await expect(page.getByRole("timer")).toHaveAccessibleName("59 seconds left");
  for (let i = 0; i < 3; i++) {
    const q = await answerRight(page);
    await page.clock.runFor(500);
    await expect(page.locator(".qv-card h1")).not.toHaveText(q.text);
  }
  await answerWrong(page);
  await expect(page.locator(".lightning-cost")).toHaveText("−3s");
  await page.clock.runFor(1600);
  await scan(page, "Lightning");
  await page.clock.runFor(60000);
  await expect(page.getByRole("heading", { name: "3 right" })).toBeFocused();
  await expect(page.getByText("Review 1 missed")).toBeVisible();
  expect((await saved(page)).stats.arcade).toEqual({ lightning: 3 });
  await press(page, "Arcade");
  await expect(
    page.locator(".arcade-tile", { hasText: "Lightning" }),
  ).toContainText("Best 3");
});

// ---- Who Said It? ----
async function whoAnswer(page, right) {
  const text = await page.locator(".qv-card h1").textContent();
  const quote = quotes.find((q) => text === `“${q.quote}”`);
  await page
    .locator(".answer")
    .filter({
      has: page.getByText(right ? quote.speaker : quote.others[0], {
        exact: true,
      }),
    })
    .click();
  await expect(page.locator(".sheet-source")).toContainText(quote.source);
}
test("Who Said It? asks ten verses and reviews the misses", async ({
  page,
}) => {
  await arcade(page, "who");
  await press(page, "Start");
  for (let i = 0; i < 10; i++) {
    await whoAnswer(page, i > 1);
    if (!i) await scan(page, "Who answer");
    await page.locator(".sheet .btn").click();
  }
  await expect(page.getByRole("heading", { name: "8 of 10" })).toBeFocused();
  await page.getByText("Review 2 missed").click();
  await expect(page.locator(".review-list li")).toHaveCount(2);
  await scan(page, "Who results");
});

// ---- Timeline ----
const orderOf = (text) => events.find((e) => e.text === text).order;
async function gapOf(page) {
  const hand = await page.locator(".timeline-card h1").textContent();
  const order = orderOf(hand.replace("Where does this go? ", ""));
  const line = await page.locator(".placed-text").allTextContents();
  return line.filter((text) => orderOf(text) < order).length;
}
test("Timeline can be played by tap, by keyboard and by dragging", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await arcade(page, "timeline");
  await press(page, "Start");
  for (let i = 0; i < 7; i++) {
    await expect(page.locator(".timeline-card h1")).toBeFocused();
    const at = await gapOf(page);
    const gap = page.locator(".gap").nth(at);
    if (i % 3 === 0) await gap.click();
    else if (i % 3 === 1) {
      for (let n = 0; n <= at; n++) await page.keyboard.press("Tab");
      await expect(gap).toBeFocused();
      await page.keyboard.press("Enter");
    } else {
      const from = await page.locator(".timeline-card").boundingBox();
      const to = await gap.boundingBox();
      await page.mouse.move(from.x + 60, from.y + 30);
      await page.mouse.down();
      await page.mouse.move(to.x + 90, to.y + to.height / 2, { steps: 6 });
      await expect(gap).toHaveClass(/is-over/);
      if (i === 2) await scan(page, "Timeline drag");
      await page.mouse.up();
    }
    await expect(page.locator(".placed")).toHaveCount(i + 2);
    await expect(page.locator(".placed.is-right")).toHaveCount(1);
  }
  await expect(
    page.getByRole("heading", { name: "The line is complete" }),
  ).toBeFocused();
  await scan(page, "Timeline complete");
  await press(page, "See results");
  await expect(page.getByRole("heading", { name: "7 of 7" })).toBeFocused();
  expect((await saved(page)).stats.arcade).toEqual({ timeline: 7 });
});

test("a finger can drag the Timeline card without scrolling the page", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 360, height: 640 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await arcade(page, "timeline");
  await press(page, "Start");
  const from = await page.locator(".timeline-card").boundingBox();
  const to = await page
    .locator(".gap")
    .nth(await gapOf(page))
    .boundingBox();
  const cdp = await context.newCDPSession(page);
  const touch = (type, y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: from.x + 80, y }],
    });
  const start = from.y + 30;
  const end = to.y + to.height / 2;
  await touch("touchStart", start);
  for (let n = 1; n <= 8; n++)
    await touch("touchMove", start + ((end - start) * n) / 8);
  await touch("touchEnd");
  await expect(page.locator(".placed.is-right")).toHaveCount(1);
  await context.close();
});

test("dropping the card back in the hand places nothing; three misses end it", async ({
  page,
}) => {
  await arcade(page, "timeline");
  await press(page, "Start");
  const card = await page.locator(".timeline-card").boundingBox();
  await page.mouse.move(card.x + 60, card.y + 30);
  await page.mouse.down();
  await page.mouse.move(card.x + 120, card.y + 44, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator(".placed")).toHaveCount(1);
  for (let i = 0; i < 3; i++) {
    const at = await gapOf(page);
    await page
      .locator(".gap")
      .nth(at ? 0 : 1)
      .click();
    await expect(page.locator(".placed.is-wrong")).toHaveCount(1);
  }
  await expect(
    page.getByRole("heading", { name: "Out of lives" }),
  ).toBeFocused();
  await press(page, "See results");
  await expect(page.getByRole("heading", { name: "0 of 7" })).toBeFocused();
});

// ---- Daily Word ----
test("Daily Word keeps today's tries, ends once and shares a grid", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2027, 2, 10, 12));
  await page.addInitScript(() => {
    navigator.share = async ({ text }) => {
      window.shared = text;
    };
  });
  const { word, clue } = wordFor("2027-03-10");
  await arcade(page, "word");
  await page.keyboard.type("z".repeat(word.length));
  await page.keyboard.press("Enter");
  await expect(page.locator(".word-cell.is-miss")).toHaveCount(word.length);
  await press(page, "Clue");
  await expect(page.getByText(`Clue: ${clue}`)).toBeVisible();
  await scan(page, "Daily Word");
  await page.reload();
  await expect(page.locator(".word-cell.is-miss")).toHaveCount(word.length);
  for (const letter of word)
    await page.locator(".key", { hasText: letter }).click();
  await press(page, "Enter");
  await expect(
    page.getByRole("heading", { name: "Solved in 2!" }),
  ).toBeVisible();
  await scan(page, "Daily Word solved");
  await press(page, "Share result");
  const text = await page.evaluate(() => window.shared);
  expect(text).toContain("Daily Word 2027-03-10 2/6");
  expect(text).not.toContain(word);
  // Coming back the same day shows the result and earns nothing more.
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Solved in 2!" }),
  ).toBeVisible();
  await expect(page.locator(".keyboard")).toHaveCount(0);
  const { stats } = await saved(page);
  expect(stats.correct).toBe(1);
  expect(stats.arcade).toEqual({ word: 1 });
  await page.clock.setFixedTime(new Date(2027, 2, 11, 12));
  await page.reload();
  await expect(page.locator(".keyboard")).toBeVisible();
});

test("six wrong tries show the word", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 2, 10, 12));
  const { word } = wordFor("2027-03-10");
  await arcade(page, "word");
  for (let i = 0; i < 6; i++) {
    await page.keyboard.type("z".repeat(word.length));
    await page.keyboard.press("Enter");
  }
  await expect(
    page.getByRole("heading", { name: `It was ${word}` }),
  ).toBeVisible();
});

// ---- Quiz Board ----
test("Quiz Board plays every square, resumes, and names a winner", async ({
  page,
}) => {
  test.slow();
  await arcade(page, "board");
  await page.getByLabel("Player 1 name").fill("Mina");
  await page.getByLabel("Player 2 name").fill("Marina");
  await press(page, "Start");
  for (let i = 0; i < 18; i++) {
    await expect(
      page.getByRole("heading", {
        name: `${i % 2 ? "Marina" : "Mina"}, pick a square`,
      }),
    ).toBeFocused();
    if (i === 3) {
      await scan(page, "Quiz Board");
      // Leaving and coming back carries on from the same board.
      await press(page, "Leave game");
      await expect(
        page.locator(".arcade-tile", { hasText: "Quiz Board" }),
      ).toContainText("Saved game");
      await page.reload();
      await page.locator(".arcade-tile", { hasText: "Quiz Board" }).click();
      await expect(page.getByText("3 of 18 squares played")).toBeVisible();
      await scan(page, "Quiz Board resume");
      await press(page, "Continue");
      await expect(page.locator(".quiz-square:disabled")).toHaveCount(3);
    }
    await page.locator(".quiz-square:not(:disabled)").first().click();
    // Mina is always right, Marina never is.
    if (i % 2) await answerWrong(page);
    else await answerRight(page);
    if (i === 4) {
      // A refresh on the reveal neither asks again nor scores twice.
      const before = await stored(page, "kinesa-arcade-board");
      await page.reload();
      await press(page, "Continue");
      await expect(page.locator(".sheet")).toBeVisible();
      expect(await stored(page, "kinesa-arcade-board")).toEqual(before);
    }
    await page.locator(".sheet .btn").click();
  }
  await expect(page.getByRole("heading", { name: "Mina won!" })).toBeFocused();
  await scan(page, "Quiz Board results");
  expect(await stored(page, "kinesa-arcade-board")).toBeNull();
  expect((await saved(page)).stats.correct).toBe(9);
});

test("a damaged Quiz Board save starts a new game", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "kinesa-arcade-board",
      JSON.stringify({ version: 1, game: { names: ["A", 5], squares: [] } }),
    ),
  );
  await arcade(page, "board");
  await expect(page.getByLabel("Player 1 name")).toBeVisible();
});

// ---- Top Answers ----
test("Top Answers plays four rounds with a steal and an undo", async ({
  page,
}) => {
  await arcade(page, "top");
  await page.getByLabel("Team 1 name").fill("Reds");
  await page.getByLabel("Team 2 name").fill("Blues");
  await press(page, "Start");
  const miss = () => press(page, "Not on the list");
  for (let round = 0; round < 4; round++) {
    const team = round % 2 ? "Blues" : "Reds";
    await expect(
      page.getByRole("heading", { name: `${team} answers` }),
    ).toBeFocused();
    if (!round) await scan(page, "Top Answers reader");
    await press(page, /reader/);
    const prompt = await page.locator(".top-card h1").textContent();
    const list = lists.find((l) => l.prompt === prompt);
    const answers = page.locator(".top-list button");
    await expect(answers).toHaveCount(list.answers.length);
    if (round === 1) {
      // The whole list found wins the round outright.
      for (let i = 0; i < list.answers.length; i++)
        await answers.nth(i).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        `Blues scores ${list.answers.length * 10}`,
      );
    } else {
      await answers.nth(0).click();
      await miss();
      await press(page, "Undo");
      await expect(page.locator(".strikes .is-on")).toHaveCount(0);
      for (let i = 0; i < 3; i++) await miss();
      await expect(page.locator(".top-turn")).toContainText(
        `${round % 2 ? "Reds" : "Blues"} can steal 10`,
      );
      if (!round) await scan(page, "Top Answers steal");
      if (round) await miss();
      else await answers.nth(1).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        round ? `${team} scores 10` : "Blues steals 20",
      );
    }
    await expect(page.locator(".sheet-source")).toContainText(list.source);
    if (!round) await scan(page, "Top Answers list");
    await page.locator(".play-actions .btn-go").click();
  }
  await expect(page.getByRole("heading", { name: "Blues won!" })).toBeFocused();
  await scan(page, "Top Answers results");
});

// ---- Every arcade screen, at three widths ----
for (const [width, height] of [
  [360, 640],
  [390, 844],
  [1280, 800],
]) {
  test(`arcade screens fit and pass the scan at ${width}×${height}`, async ({
    page,
  }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date(2027, 2, 10, 12));
    const look = async (name) => {
      await check(page);
      await scan(page, `${name} at ${width}`);
    };
    const inView = async (locator) => {
      const box = await locator.boundingBox();
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    };
    await page.goto("/#arcade");
    await look("Arcade");
    await arcade(page, "emoji");
    await look("Emoji start");
    await press(page, "Start");
    await look("Emoji");
    await inView(page.locator(".arcade-tools"));
    await arcade(page, "lightning");
    await press(page, "Start");
    await look("Lightning");
    await inView(page.locator(".answer").last());
    await arcade(page, "who");
    await press(page, "Start");
    await look("Who");
    await inView(page.locator(".answer").last());
    await arcade(page, "timeline");
    await press(page, "Start");
    for (let i = 0; i < 4; i++)
      await page
        .locator(".gap")
        .nth(await gapOf(page))
        .click();
    await look("Timeline");
    await arcade(page, "word");
    await look("Daily Word");
    await inView(page.locator(".keyboard"));
    await arcade(page, "board");
    for (let i = 0; i < 2; i++) await press(page, "Add player");
    for (let i = 1; i <= 4; i++)
      await page
        .getByLabel(`Player ${i} name`)
        .fill(`Kyrillos and family ${i}`.slice(0, 20));
    await look("Quiz Board setup");
    await press(page, "Start");
    await look("Quiz Board");
    await page.locator(".quiz-square").first().click();
    await look("Quiz Board question");
    expect(await currentQuestion(page)).toBeTruthy();
    await arcade(page, "top");
    await look("Top Answers setup");
    await press(page, "Start");
    await press(page, /reader/);
    await look("Top Answers");
  });
}
