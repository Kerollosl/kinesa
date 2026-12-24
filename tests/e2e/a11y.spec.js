import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import {
  answerRight,
  answerWrong,
  questions,
  seed,
  spinToQuestion,
  vsBot,
  withSupportUrl,
} from "./helpers.js";

// An automated accessibility scan of every main screen with axe's default
// rules (WCAG A and AA plus best practice), none switched off. It cannot judge
// everything: axe leaves the contrast of text drawn straight on the purple
// gradient as "needs review", so that is still checked by hand.
async function scan(page, name) {
  // Entrances have ended (motion is reduced in these tests), so colours are final.
  await page.waitForTimeout(250);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const found = violations.flatMap((v) =>
    v.nodes.map((n) => `${name}: ${v.id} ${n.target.join(" ")}`),
  );
  expect.soft(found, found.join("\n")).toEqual([]);
}

const stats = {
  version: 2,
  games: 9,
  wins: 4,
  correct: 120,
  badges: ["bible", "history"],
  xp: 1840,
  bestStreak: 6,
  categoryCorrect: { bible: 26, history: 12, saints: 4 },
  daily: {
    lastDate: "2027-03-09",
    streak: 2,
    best: 5,
    freezes: 1,
    results: {
      "2027-03-06": { correct: 5, total: 5 },
      "2027-03-08": { correct: 3, total: 5 },
      "2027-03-09": { correct: 4, total: 5 },
    },
  },
};

test("Home, the tabs and the dialogs pass the scan", async ({ page }) => {
  // With the support link and its sentence, so they are scanned too.
  await withSupportUrl(page, "https://example.org/support");
  await page.clock.setFixedTime(new Date(2027, 2, 10, 9));
  await page.addInitScript(
    (value) => localStorage.setItem("kinesa-stats", JSON.stringify(value)),
    stats,
  );
  await seed(page, vsBot({ phase: "spin" }));
  await expect(page.getByRole("button", { name: /Continue/ })).toBeVisible();
  await scan(page, "Home");
  await page.getByRole("button", { name: "How to play" }).click();
  await scan(page, "How to play");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Settings" }).click();
  await scan(page, "Settings");
  await page.getByRole("button", { name: "Privacy" }).click();
  await expect(page.getByRole("dialog", { name: "Privacy" })).toBeVisible();
  await scan(page, "Privacy");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Categories" }).last().click();
  await scan(page, "Categories");
  await page.locator(".cat-tile").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await scan(page, "Category");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Trophies" }).last().click();
  await expect(page.locator(".week")).toBeVisible();
  await scan(page, "Trophies");
  await page.getByRole("button", { name: "Home" }).last().click();
  await page.getByRole("button", { name: /New game/ }).click();
  await scan(page, "Replace game");
});

test("a classic game passes the scan from the wheel to the results", async ({
  page,
}) => {
  const question = questions[20];
  await seed(page, vsBot({ phase: "spin", round: 15 }));
  await page.getByRole("button", { name: /Continue/ }).click();
  await expect(page.getByRole("heading", { name: "Your turn" })).toBeVisible();
  await scan(page, "Board");
  await page.getByRole("button", { name: "How to play" }).click();
  await scan(page, "Rules in game");
  await page.keyboard.press("Escape");
  await page.evaluate(
    (game) => {
      localStorage.setItem(
        "kinesa-match",
        JSON.stringify({ version: 2, mode: "random", game }),
      );
    },
    vsBot({ question, round: 15 }),
  );
  await page.reload();
  await page.getByRole("button", { name: /Continue/ }).click();
  await expect(page.locator(".qv-card h1")).toHaveText(question.text);
  await scan(page, "Question");
  await answerWrong(page);
  await expect(page.locator(".sheet")).toBeVisible();
  await scan(page, "Reveal");
  await page.getByRole("button", { name: "Mina’s turn" }).click();
  await expect(page.locator(".rival")).toBeVisible();
  await scan(page, "Rival");
  await page.getByRole("button", { name: "See results" }).click();
  await expect(page.locator(".results h1")).toBeVisible();
  await scan(page, "Results");
  await page.locator(".review summary").click();
  await scan(page, "Review");
});

test("picking a category passes the scan", async ({ page }) => {
  await seed(page, vsBot({ phase: "pick" }));
  await page.getByRole("button", { name: /Continue/ }).click();
  await expect(page.locator(".pick")).toBeVisible();
  await scan(page, "Pick");
});

test("friends setup and the handoff pass the scan", async ({ page }) => {
  await page.goto("/");
  await scan(page, "Home, new player");
  await page.getByRole("button", { name: /Friends/ }).click();
  await page.getByRole("button", { name: /Add player/ }).click();
  await scan(page, "Friends setup");
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.locator(".scoreboard .seat")).toHaveCount(3);
  await scan(page, "Board, three players");
  await spinToQuestion(page);
  await answerWrong(page);
  await page.getByRole("button", { name: /^Pass to/ }).click();
  await expect(page.locator(".handoff")).toBeVisible();
  await scan(page, "Handoff");
});

// Plays a quick round to its results, scanning the first question on the way.
async function playThrough(page, name) {
  await expect(page.locator(".qv-card h1")).toBeVisible();
  await scan(page, `${name} question`);
  await answerWrong(page);
  await expect(page.locator(".sheet")).toBeVisible();
  await scan(page, `${name} reveal`);
  for (;;) {
    const next = page.locator(".sheet .btn");
    const last = (await next.textContent()).includes("See results");
    await next.click();
    if (last) break;
    await answerRight(page);
  }
  await expect(page.locator(".results h1")).toBeVisible();
  await scan(page, `${name} results`);
}

test("Today’s five passes the scan", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Today’s 5" }).click();
  await playThrough(page, "Daily");
  await page.getByRole("button", { name: "Home" }).click();
  await expect(
    page.getByRole("button", { name: "Today’s 5: done, 4 of 5" }),
  ).toBeVisible();
  await scan(page, "Home, daily done");
});

test("a category round against bots passes the scan", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Categories" }).last().click();
  await page.locator(".cat-tile").first().click();
  await page.getByRole("dialog").getByRole("button", { name: /Play/ }).click();
  await playThrough(page, "Category round");
});
