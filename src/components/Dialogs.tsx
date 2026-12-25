import type { ComponentType } from "react";
import { Check, Disc3, Play, Trophy, type LucideIcon } from "lucide-react";
import { CategoryIcon } from "./Wheel.tsx";
import { CopticCross } from "./Ornaments.tsx";
import { masteryFor } from "../progress.ts";
import { spotlight } from "../daily.ts";
import { questions } from "../data.ts";
import { activeIndex } from "../engine.ts";
import { Avatar } from "./play/Parts.tsx";
import { APP_NAME, SUPPORT_URL, isLink } from "../appInfo.ts";
import type { AnyGame, Category, Stats } from "../types.ts";

const RULES: [LucideIcon | ComponentType<{ size?: number }>, string][] = [
  [Disc3, "Spin to get a category."],
  [Check, "Right? Spin again. Wrong? Next player."],
  [
    CopticCross,
    "Every 3 right answers, or landing on the cross, lets you pick a category. Get it right to win it.",
  ],
  [Trophy, "Win all 6 categories first (3 in Quick)."],
];

export function HelpDialog({ onDone }: { onDone: () => void }) {
  return (
    <div className="dialog help">
      <h2 id="modal-title">How to play</h2>
      <ol className="rules">
        {RULES.map(([Icon, text], i) => (
          <li key={i}>
            <span className="rule-icon" aria-hidden="true">
              <Icon size={22} />
            </span>
            <span>{text}</span>
          </li>
        ))}
      </ol>
      <p className="fine">
        Stuck? 50/50 removes two wrong answers, twice a game.
      </p>
      <button className="btn btn-go btn-block" onClick={onDone}>
        Got it
      </button>
    </div>
  );
}

// Every sentence describes what the code does; change them together.
export function PrivacyDialog({ onDone }: { onDone: () => void }) {
  return (
    <div className="dialog privacy">
      <h2 id="modal-title">Privacy</h2>
      <p className="dialog-lead">
        {APP_NAME} saves your progress, settings, nickname, recently seen
        questions, today’s Daily Word tries and unfinished games on this device.
        An unfinished game includes the names of everyone playing.
      </p>
      <p className="dialog-lead">
        There are no accounts, ads, analytics or tracking, and the game does not
        contact any outside service{isLink(SUPPORT_URL) && " while you play"}.
      </p>
      <p className="dialog-lead">
        If you share a result, its picture and a line of text go only where you
        choose. They can include the winner’s name. A Daily Word result is only
        text. If sharing is not available, the picture is downloaded, or the
        text is copied, instead.
      </p>
      {isLink(SUPPORT_URL) && (
        <p className="dialog-lead">
          If you send a message with Contact support, what you write, the app’s
          name and any email address you add go through Google to the
          developer’s email. Nothing is sent until you press Send.
        </p>
      )}
      <p className="dialog-lead">
        To delete the saved data, clear this site’s data in your browser
        settings.
      </p>
      <button className="btn btn-go btn-block" onClick={onDone}>
        Got it
      </button>
    </div>
  );
}

export function CategoryDialog({
  category: c,
  stats,
  onPlay,
}: {
  category: Category;
  stats: Stats;
  onPlay: () => void;
}) {
  const count = stats.categoryCorrect[c.id] || 0;
  const tier = masteryFor(count);
  const boosted = spotlight().id === c.id;
  const total = questions.filter((q) => q.category === c.id).length;
  return (
    <div
      className="dialog category-dialog"
      style={{ "--cat": c.color, "--cat-ink": c.ink, "--cat-pale": c.pale }}
    >
      <span className="dialog-badge" aria-hidden="true">
        <CategoryIcon category={c} size={40} />
      </span>
      <h2 id="modal-title">{c.name}</h2>
      <p className="dialog-lead">{c.detail}</p>
      <ul className="dialog-facts">
        <li>{total} questions</li>
        <li>{count} right so far</li>
        {tier && <li className={`is-${tier.id}`}>{tier.label}</li>}
        {boosted && <li className="is-boost">1.5× XP this week</li>}
      </ul>
      <button className="btn btn-go btn-block" onClick={onPlay}>
        <Play size={20} fill="currentColor" aria-hidden="true" /> Play 10
        questions
      </button>
    </div>
  );
}

export function ReplaceDialog({
  game,
  onResume,
  onReplace,
}: {
  game: AnyGame;
  onResume: () => void;
  onReplace: () => void;
}) {
  const player = game.players[activeIndex(game)];
  return (
    <div className="dialog">
      <span className="dialog-avatar">
        <Avatar kind={player.kind} size="lg" />
      </span>
      <h2 id="modal-title">Start a new game?</h2>
      <p className="dialog-lead">
        This ends your current game
        {game.players.length > 1
          ? ` with ${game.players
              .filter((p) => p !== game.players.find((x) => !x.isBot))
              .map((p) => p.name)
              .join(", ")}`
          : ""}
        .
      </p>
      <div className="dialog-actions">
        <button className="btn btn-soft" onClick={onResume}>
          Keep playing
        </button>
        <button className="btn btn-go" onClick={onReplace}>
          New game
        </button>
      </div>
    </div>
  );
}
