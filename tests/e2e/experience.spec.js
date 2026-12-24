import { test, expect } from "@playwright/test";
import { createGame } from "../../src/engine.ts";
import { dailyPlan } from "../../src/daily.ts";
import { dayKey } from "../../src/calendar.ts";
import {
  answerRight,
  answerWrong,
  currentQuestion,
  questions,
  saved,
  seed,
  spinToQuestion,
  withSupportUrl,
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
  await page.getByRole("button", { name: "Today’s 5" }).click();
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
    page.getByRole("button", { name: "Today’s 5: done, 5 of 5" }),
  ).toBeVisible();
  const { stats } = await saved(page);
  expect(stats.daily.streak).toBe(1);
});

test("Today’s five reviews the ones you missed", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Today’s 5" }).click();
  const missed = await answerWrong(page);
  await page.getByRole("button", { name: "Next question" }).click();
  for (let i = 1; i < 5; i++) {
    await answerRight(page);
    await page
      .getByRole("button", { name: i === 4 ? "See results" : "Next question" })
      .click();
  }
  await expect(page.getByRole("heading", { name: "4 of 5" })).toBeVisible();
  const review = page.locator(".review");
  await expect(review.locator("summary")).toHaveText("Review 1 missed");
  await review.locator("summary").press("Enter");
  await expect(review.locator(".review-list h2")).toHaveText([missed.text]);
  await expect(review.locator(".review-answer")).toContainText(
    missed.answers[missed.correct],
  );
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
    page.getByRole("button", { name: "Today’s 5", exact: true }),
  ).toBeVisible();
});

// A daily five dealt for `day`, saved one question in, with the stats to go with it.
async function seedDaily(page, day, daily) {
  const game = createGame([{ name: "You" }], () => 0.5, {
    structure: "simultaneous",
    settings: {
      tier: "medium",
      questions: 5,
      plan: dailyPlan(day),
      daily: dayKey(day),
    },
  });
  await page.addInitScript((value) => {
    if (sessionStorage.getItem("kinesa-seeded")) return;
    localStorage.setItem(
      "kinesa-stats",
      JSON.stringify({
        version: 2,
        games: 9,
        wins: 0,
        correct: 30,
        badges: [],
        xp: 400,
        bestStreak: 3,
        categoryCorrect: {},
        daily: value,
      }),
    );
    localStorage.setItem(
      "kinesa-match-meta",
      JSON.stringify({ xpStart: 400, badgesStart: [], categoryStart: {} }),
    );
  }, daily);
  await seed(page, game, "daily");
}
async function finishFive(page) {
  for (let i = 0; i < 5; i++) {
    await answerRight(page);
    await page
      .getByRole("button", { name: i === 4 ? "See results" : "Next question" })
      .click();
  }
  await expect(page.locator(".results h1")).toBeVisible();
}
const played = { correct: 4, total: 5, score: 500 };

test("an old five finished late spends no freeze on a streak that has ended", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2027, 2, 10, 12));
  await seedDaily(page, new Date(2027, 2, 7), {
    lastDate: "2027-03-05",
    streak: 4,
    best: 4,
    freezes: 1,
    results: { "2027-03-05": played },
  });
  await page.getByRole("button", { name: /Continue/ }).click();
  await finishFive(page);
  await expect(page.locator(".results-sub")).toHaveText(
    "Today’s five is ready.",
  );
  await expect(page.locator(".results-stats")).toContainText("0day streak");
  const { daily } = (await saved(page)).stats;
  expect([daily.lastDate, daily.streak, daily.freezes]).toEqual([
    "2027-03-07",
    1,
    1,
  ]);
});

test("yesterday’s five finished after today’s leaves the streak alone", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2027, 2, 10, 12));
  await seedDaily(page, new Date(2027, 2, 9), {
    lastDate: "2027-03-10",
    streak: 5,
    best: 5,
    freezes: 0,
    results: { "2027-03-08": played, "2027-03-10": played },
  });
  await page.getByRole("button", { name: /Continue/ }).click();
  await finishFive(page);
  await expect(page.locator(".results-sub")).toHaveText("New five tomorrow.");
  await expect(page.locator(".results-stats")).toContainText("5day streak");
  const { daily } = (await saved(page)).stats;
  expect([daily.lastDate, daily.streak]).toEqual(["2027-03-10", 5]);
  expect(Object.keys(daily.results).sort()).toEqual([
    "2027-03-08",
    "2027-03-09",
    "2027-03-10",
  ]);
});

for (const lastDate of ["2027-03-24", "9999-99-99"])
  test(`a last-played date of ${lastDate} does not hold the streak back`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date(2027, 2, 10, 12));
    await seedDaily(page, new Date(2027, 2, 10), {
      lastDate,
      streak: 3,
      best: 3,
      freezes: 0,
      results: {},
    });
    await page.getByRole("button", { name: /Continue/ }).click();
    await finishFive(page);
    await expect(page.locator(".results-stats")).toContainText("1day streak");
    const { daily } = (await saved(page)).stats;
    expect([daily.lastDate, daily.streak]).toEqual(["2027-03-10", 1]);
  });

for (const [name, day, headline] of [
  ["today’s five", new Date(2027, 2, 10), "Today: 5/5"],
  ["an earlier day’s five", new Date(2027, 2, 9), "Daily: 5/5"],
])
  test(`the share image for ${name} says "${headline}"`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(2027, 2, 10, 12));
    // Note every line of text drawn on a canvas.
    await page.addInitScript(() => {
      const draw = CanvasRenderingContext2D.prototype.fillText;
      window.drawn = [];
      CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
        window.drawn.push(String(text));
        return draw.call(this, text, ...rest);
      };
    });
    await seedDaily(page, day, {
      lastDate: null,
      streak: 0,
      best: 0,
      freezes: 0,
      results: {},
    });
    await page.getByRole("button", { name: /Continue/ }).click();
    await finishFive(page);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Share result" }).click();
    await download;
    const drawn = await page.evaluate(() => window.drawn);
    expect(drawn).toContain(headline);
    expect(drawn.filter((text) => /^(Today|Daily):/.test(text))).toEqual([
      headline,
    ]);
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

test("Trophies show the daily week, streaks, freezes and best run", async ({
  page,
}) => {
  // Wednesday 10 March 2027.
  await page.clock.setFixedTime(new Date(2027, 2, 10, 12));
  await page.addInitScript(() =>
    localStorage.setItem(
      "kinesa-stats",
      JSON.stringify({
        version: 2,
        games: 9,
        wins: 4,
        correct: 61,
        badges: ["bible"],
        xp: 900,
        bestStreak: 7,
        categoryCorrect: { bible: 6 },
        daily: {
          lastDate: "2027-03-09",
          streak: 3,
          best: 9,
          freezes: 1,
          results: {
            "2027-03-09": { correct: 4, total: 5, score: 520 },
            "2027-03-08": { correct: 5, total: 5, score: 700 },
            "2027-03-07": { correct: 2, total: 5, score: 220 },
            "2027-03-04": { correct: 3, total: 5, score: 320 },
            "2027-02-20": { correct: 1, total: 5, score: 100 },
          },
        },
      }),
    ),
  );
  await page.goto("/#collection");
  await expect(page.locator(".stat-grid")).toContainText("7Best run");
  await expect(
    page.getByRole("heading", { name: "Today’s 5", level: 2 }),
  ).toBeVisible();
  const days = page.locator(".week li");
  await expect(days).toHaveCount(7);
  // Thursday to Wednesday, oldest first: 3 · · 2 5 4 and today still open.
  await expect(page.locator(".week-mark")).toHaveText([
    "3",
    "",
    "",
    "2",
    "5",
    "4",
    "",
  ]);
  await expect(days.nth(0)).toContainText("Thursday: 3 of 5");
  await expect(days.nth(1)).toContainText("Friday: not played");
  await expect(days.nth(6)).toContainText("Today: not played");
  await expect(days.nth(6)).toHaveClass(/is-today/);
  const facts = page.locator(".daily-facts");
  await expect(facts).toContainText("3Day streak");
  await expect(facts).toContainText("9Longest");
  await expect(facts).toContainText("1Freeze");
});

const SUPPORT_SENTENCE =
  "If you send a message with Contact support, what you write, the app’s name and any email address you add go through Google to the developer’s email. Nothing is sent until you press Send.";

for (const [name, url, count] of [
  ["a placeholder support address is not offered", "TODO_SUPPORT_URL", 0],
  [
    "a real support address is offered and explained",
    "https://example.org/support",
    1,
  ],
]) {
  test(name, async ({ page }) => {
    await withSupportUrl(page, url);
    await page.goto("/#collection");
    const about = page.locator(".fine.about");
    await expect(about).toContainText("Coptic Trivia");
    const contact = { name: "Contact support" };
    await expect(about.getByRole("button", contact)).toHaveCount(count);
    await page.getByRole("button", { name: "Settings" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator(".fine")).toContainText("Coptic Trivia");
    await expect(dialog.getByRole("button", contact)).toHaveCount(count);
    await dialog.getByRole("button", { name: "Privacy" }).click();
    await expect(dialog).toContainText("There are no accounts");
    await expect(dialog.getByText(SUPPORT_SENTENCE)).toHaveCount(count);
    await expect(dialog.getByText(/support/i)).toHaveCount(count);
  });
}

test("Privacy opens offline from Trophies and gives focus back", async ({
  page,
  context,
}) => {
  await page.goto("/#collection");
  await page.evaluate(() => document.fonts.ready);
  await context.setOffline(true);
  const privacy = page.getByRole("button", { name: "Privacy" });
  const dialog = page.getByRole("dialog", { name: "Privacy" });
  await privacy.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toContainText("saves your progress");
  await expect(dialog).toBeFocused();
  // Tab goes round inside the dialog and never reaches the page behind it.
  const close = dialog.getByRole("button", { name: "Close" });
  const done = dialog.getByRole("button", { name: "Got it" });
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(done).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(done).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(privacy).toBeFocused();
  await privacy.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(privacy).toBeFocused();
});

test("Privacy replaces Settings, takes focus, and closes to the page", async ({
  page,
}) => {
  await page.goto("/");
  const settings = page.getByRole("button", { name: "Settings" });
  await settings.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Your name").fill("Kiro");
  await dialog.getByRole("button", { name: "Privacy" }).focus();
  await page.keyboard.press("Enter");
  // One dialog, not two stacked, and the keyboard is inside it.
  await expect(dialog).toHaveCount(1);
  await expect(dialog).toHaveAccessibleName("Privacy");
  await expect(dialog).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "Got it" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(settings).toBeFocused();
  // The name typed before opening it was kept.
  await settings.click();
  await expect(dialog.getByLabel("Your name")).toHaveValue("Kiro");
});

// What the Privacy dialog says, checked against the running app.
test("the game asks only its own address for anything", async ({ page }) => {
  const outside = [];
  const own = [];
  await page.addInitScript(() => {
    // No share sheet, so the picture is made and downloaded.
    Object.defineProperty(navigator, "canShare", { value: undefined });
  });
  await page.goto("/");
  const { host } = new URL(page.url());
  const note = (address) => {
    const url = new URL(address);
    if (["blob:", "data:"].includes(url.protocol)) return;
    (url.host === host ? own : outside).push(address);
  };
  page.on("request", (request) => note(request.url()));
  page.on("websocket", (socket) => note(socket.url()));
  await page.reload();
  await page.getByRole("button", { name: "Today’s 5" }).click();
  for (;;) {
    await answerWrong(page);
    const next = page.locator(".sheet .btn");
    const last = (await next.textContent()).includes("See results");
    await next.click();
    if (last) break;
    await expect(page.locator(".qv-card h1")).toBeVisible();
  }
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Share/ }).click();
  expect((await download).suggestedFilename()).toBe("kinesa-result.png");
  expect(own.length).toBeGreaterThan(0);
  expect(outside).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);
});

test("names of friends are saved only with the unfinished game", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Friends/ }).click();
  await page.locator(".lobby-row input").nth(0).fill("Kiro");
  await page.locator(".lobby-row input").nth(1).fill("Marina-Friend");
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.locator(".scoreboard .seat")).toHaveCount(2);
  const holding = await page.evaluate(() =>
    Object.keys(localStorage).filter((key) =>
      localStorage.getItem(key).includes("Marina-Friend"),
    ),
  );
  expect(holding).toEqual(["kinesa-match"]);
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

test("a support message is sent from inside the app", async ({ page }) => {
  await withSupportUrl(page, "https://example.org/support");
  const sent = [];
  let ok = false;
  await page.route("https://example.org/support", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: { ok },
    });
  });
  await page.goto("/#collection");
  await page.getByRole("button", { name: "Contact support" }).click();
  const dialog = page.getByRole("dialog", { name: "Contact support" });
  await dialog.getByLabel("What happened?").fill("The wheel stuck");
  await dialog.getByRole("button", { name: "Send message" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByLabel("What happened?")).toHaveValue(
    "The wheel stuck",
  );
  ok = true;
  await dialog.getByRole("button", { name: "Send message" }).click();
  await expect(dialog.getByRole("status")).toContainText("was sent");
  expect(sent[1]).toEqual({
    app: "Coptic Trivia",
    message: "The wheel stuck",
    reply: "",
    website: "",
  });
});
