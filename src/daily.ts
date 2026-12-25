import { categories, questions } from "./data.ts";
import { dateFromKey, dayKey, isoWeek } from "./calendar.ts";
import type { DailyResult, Stats } from "./types.ts";

export const DAILY_LENGTH = 5;
export const DAILY_XP = 30;
export const SPOTLIGHT_MULTIPLIER = 1.5;

// FNV-1a hash into mulberry32: the same date always deals the same set.
export function seeded(text: string) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Five questions from five different categories, in a dealt order.
export function dailyPlan(date = new Date()) {
  const random = seeded(`kinesa-daily-${dayKey(date)}`);
  const order = categories.map((c) => c.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.slice(0, DAILY_LENGTH).map((id) => {
    const pool = questions.filter(
      (q) => q.category === id && q.difficulty !== "easy",
    );
    const source = pool.length
      ? pool
      : questions.filter((q) => q.category === id);
    return source[Math.floor(random() * source.length)].id;
  });
}

// One category a week earns extra XP.
export const spotlight = (date = new Date()) =>
  categories[isoWeek(date) % categories.length];

const shift = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export function dailyStatus(stats: Stats, date = new Date()) {
  const key = dayKey(date);
  const { lastDate, streak, best, freezes, results } = stats.daily;
  const alive =
    lastDate === key ||
    lastDate === dayKey(shift(date, -1)) ||
    (freezes > 0 && lastDate === dayKey(shift(date, -2)));
  return {
    key,
    done: !!results[key],
    result: results[key] || null,
    streak: alive ? streak : 0,
    best,
    freezes,
  };
}

// The last seven days, oldest first and today last, each with its result.
export function dailyWeek(stats: Stats, date = new Date(), days = 7) {
  return Array.from({ length: days }, (_, i) => {
    const day = shift(date, i - (days - 1));
    const key = dayKey(day);
    return {
      key,
      date: day,
      result: stats.daily.results[key] ?? null,
      today: i === days - 1,
    };
  });
}

// The day a daily game counts for: the date it was dealt for, however late it
// is finished. A date still to come counts as today.
export function playedOn(key: string | null, now = new Date()) {
  const own = key ? dateFromKey(key) : null;
  return own && own <= now ? own : now;
}

// Records a day's result once. A missed day spends a streak freeze if one is saved;
// every seventh day in a row earns a freeze (up to two). `date` is the day the
// five was dealt for and `now` is when it was finished, which can be days later.
export function recordDaily(
  stats: Stats,
  { correct, total, score }: DailyResult,
  date = new Date(),
  now = date,
): { stats: Stats; usedFreeze: boolean; earnedFreeze: boolean } {
  const key = dayKey(date);
  const today = dayKey(now);
  const daily = stats.daily;
  if (daily.results[key])
    return { stats, usedFreeze: false, earnedFreeze: false };
  // Keep two months of results on the device.
  const results = {
    ...Object.fromEntries(
      Object.entries(daily.results)
        .sort(([a], [b]) => (a < b ? 1 : -1))
        .slice(0, 59),
    ),
    [key]: { correct, total, score },
  };
  // A day before the last one on record keeps its result; the streak has moved on.
  // A last day after today is a clock that once ran ahead: it must not hold the
  // streak until that day comes, so the streak starts again from this one.
  if (daily.lastDate && daily.lastDate > key && daily.lastDate <= today)
    return {
      stats: {
        ...stats,
        xp: stats.xp + DAILY_XP,
        daily: { ...daily, results },
      },
      usedFreeze: false,
      earnedFreeze: false,
    };
  const yesterday = dayKey(shift(date, -1));
  const dayBefore = dayKey(shift(date, -2));
  let streak = 1;
  let freezes = daily.freezes;
  let usedFreeze = false;
  // A freeze saves a streak that is still alive: one finished two days late has ended.
  const alive = key === today || key === dayKey(shift(now, -1));
  if (daily.lastDate === yesterday) streak = daily.streak + 1;
  else if (daily.lastDate === dayBefore && freezes > 0 && alive) {
    streak = daily.streak + 1;
    freezes -= 1;
    usedFreeze = true;
  }
  const earnedFreeze = streak % 7 === 0 && freezes < 2;
  if (earnedFreeze) freezes += 1;
  return {
    stats: {
      ...stats,
      xp: stats.xp + DAILY_XP,
      daily: {
        lastDate: key,
        streak,
        best: Math.max(daily.best, streak),
        freezes,
        results,
      },
    },
    usedFreeze,
    earnedFreeze,
  };
}
