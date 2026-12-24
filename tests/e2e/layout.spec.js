import { test, expect } from "@playwright/test";
import { questions, seed, vsBot, withSupportUrl } from "./helpers.js";

// No sideways scroll, readable text and thumb-sized targets on every screen.
async function check(page) {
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
      if (box.height < 40 || box.width < 40)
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

for (const [width, height] of [
  [360, 640],
  [390, 844],
  [430, 932],
  [1024, 768],
]) {
  test(`screens fit at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // The support link and its sentence make these screens their longest.
    await withSupportUrl(page, "https://example.org/support");
    // A long daily streak and a two-digit level: the widest the header gets.
    await page.addInitScript(() => {
      const now = new Date();
      const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
        .map((n) => String(n).padStart(2, "0"))
        .join("-");
      localStorage.setItem(
        "kinesa-stats",
        JSON.stringify({
          version: 2,
          games: 400,
          wins: 200,
          correct: 4000,
          badges: [],
          xp: 60000,
          bestStreak: 12,
          categoryCorrect: {},
          daily: {
            lastDate: today,
            streak: 365,
            best: 365,
            freezes: 2,
            results: { [today]: { correct: 5, total: 5, score: 900 } },
          },
        }),
      );
    });
    await seed(page, vsBot({ question: questions[10] }));
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator(".streak-pill")).toHaveText("365");
    await check(page);
    await page.getByRole("button", { name: /Continue/ }).click();
    await expect(page.locator(".answer")).toHaveCount(4);
    await check(page);
    const box = await page.locator(".answer").last().boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    await page.locator(".answer").nth(questions[10].correct).click();
    const next = page.locator(".sheet .btn");
    await expect(next).toBeVisible();
    await check(page);
    await next.click();
    await expect(
      page.getByRole("button", { name: "Spin", exact: true }),
    ).toBeVisible();
    const spin = await page
      .getByRole("button", { name: "Spin", exact: true })
      .boundingBox();
    expect(spin.y + spin.height).toBeLessThanOrEqual(height);
    await check(page);
    for (const tab of ["Categories", "Trophies"]) {
      await page.goto(
        `/#${tab === "Categories" ? "categories" : "collection"}`,
      );
      await expect(page.getByRole("heading", { name: tab })).toBeVisible();
      await check(page);
    }
    // Privacy, first from Trophies and then from Settings, all of it in reach.
    for (const fromSettings of [false, true]) {
      if (fromSettings)
        await page.getByRole("button", { name: "Settings" }).click();
      const open = page.getByRole("button", { name: "Privacy" }).last();
      const target = await open.boundingBox();
      expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(40);
      await open.click();
      const dialog = page.getByRole("dialog", { name: "Privacy" });
      await expect(dialog).toBeVisible();
      await check(page);
      const modal = await dialog.boundingBox();
      expect(modal.y).toBeGreaterThanOrEqual(0);
      expect(modal.y + modal.height).toBeLessThanOrEqual(height);
      expect(
        await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(0);
      await dialog.getByRole("button", { name: "Got it" }).click();
      await expect(dialog).toHaveCount(0);
    }
  });
}
