import {
  Check,
  Flame,
  Gamepad2,
  Play,
  Trophy,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { categories } from "../data.ts";
import { CategoryIcon } from "./Wheel.tsx";
import { MASTERY, levelInfo, masteryFor, nextMastery } from "../progress.ts";
import { dailyStatus, dailyWeek } from "../daily.ts";
import AboutLinks from "./AboutLinks.tsx";
import type { Stats } from "../types.ts";

const weekday = (date: Date, width: "narrow" | "long") =>
  new Intl.DateTimeFormat("en", { weekday: width }).format(date);

// Today's 5 over the last week: right answers on the days played, then the streak.
function DailyWeek({ stats }: { stats: Stats }) {
  const daily = dailyStatus(stats);
  return (
    <section className="daily-card" aria-labelledby="daily-title">
      <h2 id="daily-title">Today’s 5</h2>
      <ol className="week" aria-label="Last 7 days">
        {dailyWeek(stats).map(({ key, date, result, today }) => (
          <li
            key={key}
            className={`${result ? "is-played" : ""} ${today ? "is-today" : ""}`}
          >
            <span className="week-day" aria-hidden="true">
              {weekday(date, "narrow")}
            </span>
            <span className="week-mark" aria-hidden="true">
              {result ? result.correct : ""}
            </span>
            <span className="sr-only">
              {today ? "Today" : weekday(date, "long")}:{" "}
              {result ? `${result.correct} of ${result.total}` : "not played"}
            </span>
          </li>
        ))}
      </ol>
      <ul className="daily-facts">
        {(
          [
            [daily.streak, "Day streak"],
            [daily.best, "Longest"],
            [daily.freezes, daily.freezes === 1 ? "Freeze" : "Freezes"],
          ] as [number, string][]
        ).map(([value, label]) => (
          <li key={label}>
            <strong>{value}</strong>
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Level, a few numbers, the daily week, and Bronze → Silver → Gold in every category.
export default function Collection({
  stats,
  onPlay,
  onPrivacy,
  onSupport,
}: {
  stats: Stats;
  onPlay: () => void;
  onPrivacy: () => void;
  onSupport: () => void;
}) {
  const level = levelInfo(stats.xp);
  const gold = MASTERY[0].min;
  return (
    <div className="page trophies">
      <h1>Trophies</h1>
      <section className="level-card" aria-label={`Level ${level.level}`}>
        <span className="level-medal is-big" aria-hidden="true">
          {level.level}
        </span>
        <div className="level-card-body">
          <strong>Level {level.level}</strong>
          <span
            className="level-bar"
            role="progressbar"
            aria-label="Progress to the next level"
            aria-valuemin={0}
            aria-valuemax={level.span}
            aria-valuenow={level.into}
          >
            <i style={{ transform: `scaleX(${level.progress})` }} />
          </span>
          <span className="level-note">
            {level.next - stats.xp} XP to level {level.level + 1}
          </span>
        </div>
      </section>
      <ul className="stat-grid" aria-label="Your numbers">
        {(
          [
            [Gamepad2, stats.games, "Games"],
            [Trophy, stats.wins, "Wins"],
            [Zap, stats.correct, "Right answers"],
            [Flame, stats.bestStreak, "Best run"],
          ] as [LucideIcon, number, string][]
        ).map(([Icon, value, label]) => (
          <li key={label}>
            <Icon size={22} aria-hidden="true" />
            <strong>{value}</strong>
            <span>{label}</span>
          </li>
        ))}
      </ul>
      <DailyWeek stats={stats} />
      <h2>Category medals</h2>
      <ul className="medal-list">
        {categories.map((c) => {
          const count = stats.categoryCorrect[c.id] || 0;
          const tier = masteryFor(count);
          const next = nextMastery(count);
          return (
            <li
              key={c.id}
              style={{ "--cat": c.color, "--cat-ink": c.ink }}
              className={tier ? `is-${tier.id}` : ""}
            >
              <span className="medal-icon" aria-hidden="true">
                <CategoryIcon category={c} size={24} />
              </span>
              <span className="medal-body">
                <strong>{c.name}</strong>
                <span
                  className="medal-bar"
                  role="progressbar"
                  aria-label={`${c.name}: ${count} right`}
                  aria-valuemin={0}
                  aria-valuemax={gold}
                  aria-valuenow={Math.min(count, gold)}
                >
                  <i
                    style={{
                      transform: `scaleX(${Math.min(1, count / gold)})`,
                    }}
                  />
                  {MASTERY.map((m) => (
                    <b
                      key={m.id}
                      className={count >= m.min ? "is-hit" : ""}
                      style={{ left: `${(m.min / gold) * 100}%` }}
                    />
                  ))}
                </span>
                <span className="medal-note">
                  {next
                    ? `${next.min - count} more for ${next.label}`
                    : "All gold!"}
                </span>
              </span>
              <span className="medal-tag">
                {tier ? (
                  tier.label
                ) : (
                  <span className="medal-count">{count}</span>
                )}
                {tier?.id === "gold" && <Check size={14} aria-hidden="true" />}
              </span>
            </li>
          );
        })}
      </ul>
      {stats.games === 0 && (
        <button className="btn btn-go btn-block" onClick={onPlay}>
          <Play size={20} fill="currentColor" aria-hidden="true" /> Play your
          first game
        </button>
      )}
      <p className="fine about">
        Saved on this device. <AboutLinks onPrivacy={onPrivacy} onSupport={onSupport} />
      </p>
    </div>
  );
}
