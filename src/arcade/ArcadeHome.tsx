import { BookOpen } from "lucide-react";
import { categories } from "../data.ts";
import { arcadeGames, type ArcadeId, type ArcadeInfo } from "./games.ts";
import { loadBoard } from "./board/board.ts";
import type { Stats } from "../types.ts";

export const dyeOf = (info: ArcadeInfo) => {
  const c = categories.find((x) => x.id === info.dye) ?? categories[0];
  return { "--cat": c.color, "--cat-ink": c.ink, "--cat-pale": c.pale };
};
// What a best result counts, for the tag on its tile.
export const bestLabel = (id: ArcadeId, best: number) =>
  id === "word"
    ? `Best streak ${best}`
    : id === "emoji"
      ? `Best ${best}/5`
      : id === "who"
        ? `Best ${best}/10`
        : id === "timeline"
          ? `Best ${best}/7`
          : `Best ${best}`;

// Every arcade game on one page: play alone, or together on one phone.
export default function ArcadeHome({
  stats,
  onOpen,
  onPractice,
}: {
  stats: Stats;
  onOpen: (id: ArcadeId) => void;
  onPractice: () => void;
}) {
  const saved = !!loadBoard();
  const tile = (info: ArcadeInfo) => {
    const { id, name, rule, icon: Icon } = info;
    const best = id === "board" || id === "top" ? 0 : stats.arcade?.[id];
    const tag =
      id === "board" && saved ? "Saved game" : best ? bestLabel(id, best) : "";
    return (
      <button
        key={id}
        className="cat-tile arcade-tile"
        style={dyeOf(info)}
        onClick={() => onOpen(id)}
      >
        <span className="cat-icon" aria-hidden="true">
          <Icon size={28} />
        </span>
        <span className="cat-name">{name}</span>
        <span className="cat-desc">{rule}</span>
        {tag && <span className="cat-tag arcade-tag">{tag}</span>}
      </button>
    );
  };
  return (
    <div className="page arcade">
      <h1>Arcade</h1>
      <h2>On your own</h2>
      <div className="cat-grid">
        {arcadeGames.filter((g) => !g.together).map(tile)}
        <button
          className="cat-tile arcade-tile is-practice"
          onClick={onPractice}
        >
          <span className="cat-icon" aria-hidden="true">
            <BookOpen size={28} />
          </span>
          <span className="cat-name">Practice a category</span>
          <span className="cat-desc">Ten questions on one topic.</span>
        </button>
      </div>
      <h2>Together, on one phone</h2>
      <div className="cat-grid">
        {arcadeGames.filter((g) => g.together).map(tile)}
      </div>
    </div>
  );
}
