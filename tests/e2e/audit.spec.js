import { test, expect } from "@playwright/test";
import { createGame } from "../../src/engine.ts";
import { openCategories, questions, saved, seed, vsBot } from "./helpers.js";

test("rapid keyboard input credits one answer once", async ({ page }) => {
  const question = questions[0];
  await seed(page, vsBot({ question }));
  await page.getByRole("button", { name: /Continue/ }).click();
  await expect(page.locator(".qv-card h1")).toHaveText(question.text);
  // Two key events can arrive before React commits the first update.
  await page.evaluate(
    (key) => {
      for (let i = 0; i < 2; i++)
        window.dispatchEvent(
          new KeyboardEvent("keydown", { key, bubbles: true }),
        );
    },
    String(question.correct + 1),
  );
  await expect(page.locator(".sheet")).toBeVisible();
  const { match, stats } = await saved(page);
  expect(match.game.players[0].correct).toBe(1);
  expect(match.game.players[0].meter).toBe(1);
  expect(stats.correct).toBe(1);
});

test("browser Back and Forward move between tabs and focus the heading", async ({
  page,
}) => {
  await page.goto("/");
  await openCategories(page);
  await page.getByRole("button", { name: "Trophies" }).last().click();
  await expect(page.getByRole("heading", { name: "Trophies" })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Categories" })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Arcade" })).toBeFocused();
  await page.goForward();
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Trophies" })).toBeFocused();
});

test("a dialog open when the question arrives holds its clock", async ({
  page,
}) => {
  await page.clock.install({ time: new Date(2027, 2, 10, 12) });
  await page.goto("/");
  await page.clock.pauseAt(new Date(2027, 2, 10, 12, 0, 5));
  await page.getByRole("button", { name: "Today’s 5" }).click();
  // The board shown for a moment before each question has the rules button.
  await page.getByRole("button", { name: "How to play" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  // The timed question is dealt behind the open dialog and waits there.
  await page.clock.runFor(1000);
  await expect
    .poll(async () => (await saved(page)).match.game.phase)
    .toBe("question");
  await page.clock.runFor(3000);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const timer = page.getByRole("timer");
  await expect(timer).toHaveAccessibleName("20 seconds left");
  // And from then on it runs.
  await page.clock.runFor(2000);
  await expect(timer).toHaveAccessibleName("18 seconds left");
});

test("the rules dialog returns focus to its button", async ({ page }) => {
  await seed(page, vsBot({ phase: "spin" }));
  await page.getByRole("button", { name: /Continue/ }).click();
  const rules = page.getByRole("button", { name: "How to play" });
  await rules.click();
  await expect(page.getByRole("dialog")).toContainText(
    "Spin to get a category",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(rules).toBeFocused();
});

test("leaving mid-spin cancels it and the board is ready again", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await seed(page, vsBot({ phase: "spin" }));
  await page.getByRole("button", { name: /Continue/ }).click();
  await page.getByRole("button", { name: "Spin", exact: true }).click();
  await page.getByRole("button", { name: "Leave game" }).click();
  await page.waitForTimeout(3500);
  expect((await saved(page)).match.game.phase).toBe("spin");
  await page.getByRole("button", { name: /Continue/ }).click();
  await expect(
    page.getByRole("button", { name: "Spin", exact: true }),
  ).toBeEnabled();
});

test("a new game never replaces an unfinished one without asking", async ({
  page,
}) => {
  await seed(page, vsBot({ phase: "spin" }));
  await page.getByRole("button", { name: /New game/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Start a new game?");
  await dialog.getByRole("button", { name: "Keep playing" }).click();
  await expect(page.getByRole("heading", { name: "Your turn" })).toBeVisible();
  await page.getByRole("button", { name: "Leave game" }).click();
  await page.getByRole("button", { name: /New game/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "New game" })
    .click();
  await expect(page.getByRole("heading", { name: "Your turn" })).toBeVisible();
});

test("a reload after locking an answer still reveals it", async ({ page }) => {
  // What a reload during the lock beat saves: the pick is in, nothing is
  // revealed yet. Easy play has no clock to end the question instead.
  const question = questions.find((q) => q.category === "feasts");
  const game = {
    ...createGame([{ name: "You" }, { name: "Mina", isBot: true }], () => 0.5, {
      structure: "simultaneous",
      settings: { tier: "easy", category: "feasts", questions: 10 },
    }),
    phase: "question",
    question,
    used: [question.id],
    answers: { 0: { choice: question.correct, msLeft: 0 } },
  };
  await seed(page, game);
  await page.getByRole("button", { name: /Continue/ }).click();
  await expect(page.locator(".qv-card h1")).toHaveText(question.text);
  await expect(page.locator(".sheet h2")).toHaveText("Correct!");
  const { match, stats } = await saved(page);
  expect(match.game.players[0].correct).toBe(1);
  expect(stats.correct).toBe(1);
  await page.getByRole("button", { name: /Next question/ }).click();
  await expect(page.locator(".answer:not([disabled])")).toHaveCount(4);
});

test("Enter or Space continues after the answer is shown, once", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Today’s 5" }).click();
  const count = page.locator(".qv-count");
  await expect(count).toHaveText("1/5");
  await page.keyboard.press("a");
  await expect(page.locator(".sheet")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(count).toHaveText("2/5");
  await expect(page.locator(".sheet")).toHaveCount(0);

  await page.keyboard.press("2");
  await expect(page.locator(".sheet")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(count).toHaveText("3/5");

  // A held key, a key with a modifier, and other keys do nothing.
  await page.keyboard.press("c");
  await expect(page.locator(".sheet")).toBeFocused();
  await page.evaluate(() =>
    document.activeElement.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        repeat: true,
        bubbles: true,
      }),
    ),
  );
  await page.keyboard.press("Control+Enter");
  await page.keyboard.press("x");
  await expect(count).toHaveText("3/5");
  // Nor does Enter while a dialog is open over the game.
  await page.evaluate(() => {
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    document.body.append(dialog);
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    dialog.remove();
  });
  await expect(count).toHaveText("3/5");
  await expect(page.locator(".sheet")).toBeVisible();
  // On the button itself the key is the button's own: one step, not two.
  await page.getByRole("button", { name: "Next question" }).focus();
  await page.keyboard.press("Enter");
  await expect(count).toHaveText("4/5");
  await expect(page.locator(".sheet")).toHaveCount(0);
  // Another button keeps its key too: Enter on "Leave game" only leaves.
  await page.keyboard.press("d");
  await expect(page.locator(".sheet")).toBeFocused();
  await page.getByRole("button", { name: "Leave game" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: /Continue/ })).toBeVisible();
  const { game } = (await saved(page)).match;
  expect([game.phase, game.turn]).toEqual(["reveal", 3]);
});

test("two quick key presses on a reveal move one step, not past the rival", async ({
  page,
}) => {
  const question = questions[0];
  await seed(page, vsBot({ question }));
  await page.getByRole("button", { name: /Continue/ }).click();
  await page.keyboard.press(String(((question.correct + 1) % 4) + 1));
  await expect(page.locator(".sheet")).toBeFocused();
  // Both can arrive before React commits the first update.
  await page.evaluate(() => {
    for (let i = 0; i < 2; i++)
      document.activeElement.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
  });
  await expect(page.locator(".rival")).toBeVisible();
  expect((await saved(page)).match.game.phase).toBe("rival");
});

test("the two-player scoreboard is a list of players only", async ({
  page,
}) => {
  await seed(page, vsBot({ phase: "spin" }));
  await page.getByRole("button", { name: /Continue/ }).click();
  const board = page.locator("ol.scoreboard.is-versus");
  await expect(board.locator("> li")).toHaveCount(2);
  await expect(board.locator("> :not(li)")).toHaveCount(0);
  // The "vs" between them is decoration: still drawn, never read out.
  expect(
    await board.evaluate((el) => getComputedStyle(el, "::before").content),
  ).toContain("vs");
  expect(await board.ariaSnapshot()).not.toMatch(/\bvs\b/i);
});

test("the remove-player button is a full touch target", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: /Friends/ }).click();
  await page.getByRole("button", { name: /Add player/ }).click();
  const remove = page.getByRole("button", { name: "Remove player 3" });
  const box = await remove.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  // The row keeps its height and nothing spills at the narrowest width.
  const rows = await page
    .locator(".lobby-row")
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
  expect(new Set(rows).size).toBe(1);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBe(0);
});

const watchArt = (page) => {
  const art = [];
  page.on("request", (request) => {
    if (request.url().includes("/characters/")) art.push(request.url());
  });
  return art;
};

test("Home fetches the companion art once idle, so a game starts with it", async ({
  page,
}) => {
  const art = watchArt(page);
  await page.goto("/");
  await expect.poll(() => art.length, { timeout: 10_000 }).toBe(3);
  // Never ahead of the page itself: after it has loaded and painted.
  const timing = await page.evaluate(() => ({
    art: Math.min(
      ...performance
        .getEntriesByType("resource")
        .filter((entry) => entry.name.includes("/characters/"))
        .map((entry) => entry.startTime),
    ),
    load: performance.getEntriesByType("navigation")[0].loadEventEnd,
    paint: performance.getEntriesByName("first-contentful-paint")[0].startTime,
  }));
  expect(timing.art).toBeGreaterThan(timing.load);
  expect(timing.art).toBeGreaterThan(timing.paint);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.locator(".scoreboard .seat")).toHaveCount(2);
  await page.waitForTimeout(500);
  expect(art).toHaveLength(3);
});

for (const [name, connection] of [
  ["Save-Data on", { saveData: true, effectiveType: "4g" }],
  ["a 2g connection", { saveData: false, effectiveType: "2g" }],
  ["a slow-2g connection", { saveData: false, effectiveType: "slow-2g" }],
])
  test(`with ${name}, the art waits for a screen that shows it`, async ({
    page,
  }) => {
    await page.addInitScript(
      (value) =>
        Object.defineProperty(navigator, "connection", {
          value,
          configurable: true,
        }),
      connection,
    );
    const art = watchArt(page);
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: "Play", exact: true }),
    ).toBeVisible();
    await page.waitForTimeout(3000);
    expect(art).toHaveLength(0);
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect.poll(() => art.length).toBeGreaterThan(0);
  });
