import { expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { createClassic } from "../../src/classic.ts";
import { questions } from "../../src/data.ts";

export { questions };

// A classic game against one practice bot, optionally already asking `question`.
export function vsBot({ question = null, ...patch } = {}) {
  const game = createClassic(
    [{ name: "You" }, { name: "Mina", isBot: true }],
    () => 0.5,
  );
  return {
    ...game,
    ...(question ? { phase: "question", question, used: [question.id] } : {}),
    ...patch,
  };
}
export const withPlayer = (game, index, patch) => ({
  ...game,
  players: game.players.map((p, i) => (i === index ? { ...p, ...patch } : p)),
});

// Saves a game before the app loads (once per test, so reloads keep progress).
export async function seed(page, game, mode = "random", version = 2) {
  await page.addInitScript(
    (value) => {
      if (!sessionStorage.getItem("kinesa-seeded")) {
        localStorage.setItem("kinesa-match", JSON.stringify(value));
        sessionStorage.setItem("kinesa-seeded", "1");
      }
    },
    { version, mode, game },
  );
  await page.goto("/");
}
// Serves the app with this support address, whatever src/appInfo.ts holds.
export async function withSupportUrl(page, url) {
  await page.route("**/src/appInfo.ts*", async (route) => {
    const response = await route.fetch();
    const code = await response.text();
    const body = code.replace(/(SUPPORT_URL = )"[^"]*"/, `$1"${url}"`);
    expect(body).toContain(`SUPPORT_URL = "${url}"`);
    await route.fulfill({ response, body });
  });
}
export const saved = (page) =>
  page.evaluate(() => ({
    match: JSON.parse(localStorage.getItem("kinesa-match")),
    stats: JSON.parse(localStorage.getItem("kinesa-stats")),
  }));
export async function currentQuestion(page) {
  const text = await page.locator(".qv-card h1").textContent();
  return questions.find((q) => q.text === text);
}
export async function answerRight(page) {
  const q = await currentQuestion(page);
  await page.locator(".answer").nth(q.correct).click();
  return q;
}
export async function answerWrong(page) {
  const q = await currentQuestion(page);
  const hidden = (await saved(page)).match?.game?.hidden || [];
  const wrong = [0, 1, 2, 3].find(
    (i) => i !== q.correct && !hidden.includes(i),
  );
  await page.locator(".answer").nth(wrong).click();
  return q;
}
// Spins until the wheel gives a question (taking any pick it offers).
export async function spinToQuestion(page) {
  await page.getByRole("button", { name: "Spin", exact: true }).click();
  await expect(page.locator(".qv, .pick")).toBeVisible();
  if (await page.locator(".pick").isVisible())
    await page.locator(".pick-tile:not([disabled])").first().click();
  await expect(page.locator(".qv-card h1")).toBeVisible();
}
// Categories is a card in the Arcade.
export async function openCategories(page) {
  await page.getByRole("button", { name: "Arcade" }).last().click();
  await page.getByRole("button", { name: /Practice a category/ }).click();
  await expect(page.getByRole("heading", { name: "Categories" })).toBeFocused();
}

// No sideways scroll, readable text and thumb-sized targets on every screen.
// Letter keys and letter boxes are narrower, like any phone keyboard's; they
// keep the 24px that WCAG asks for.
export async function check(page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    ),
  );
  const report = await page.evaluate(() => {
    const doc = document.documentElement;
    const small = [];
    const tiny = [];
    for (const el of document.querySelectorAll("button, a[href], input")) {
      const box = el.getBoundingClientRect();
      if (!box.width || getComputedStyle(el).visibility === "hidden") continue;
      if (el.closest(".is-hidden, .sr-only, .skip-link")) continue;
      const least = el.matches(".key, .letter-box") ? 24 : 40;
      if (box.height < 40 || box.width < least)
        small.push(
          `${el.className || el.tagName}:${Math.round(box.width)}x${Math.round(box.height)}`,
        );
    }
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const el = node.parentElement;
      if (!node.textContent.trim() || !el || el.closest(".sr-only, svg"))
        continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 13 && el.getClientRects().length)
        tiny.push(`${node.textContent.trim()}:${size}`);
    }
    return { overflow: doc.scrollWidth - doc.clientWidth, small, tiny };
  });
  expect(report.overflow, "horizontal overflow").toBeLessThanOrEqual(0);
  expect(report.small, "tap targets under 40px").toEqual([]);
  expect(report.tiny, "text under 13px").toEqual([]);
}

// An automated accessibility scan of every main screen with axe's default
// rules (WCAG A and AA plus best practice), none switched off. It cannot judge
// everything: axe leaves the contrast of text drawn straight on the purple
// gradient as "needs review", so that is still checked by hand.
export async function scan(page, name) {
  // Entrances have ended (motion is reduced in these tests), so colours are final.
  await page.waitForTimeout(250);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const found = violations.flatMap((v) =>
    v.nodes.map((n) => `${name}: ${v.id} ${n.target.join(" ")}`),
  );
  expect.soft(found, found.join("\n")).toEqual([]);
}
