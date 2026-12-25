import {
  Clock,
  Grid3x3,
  LayoutGrid,
  ListOrdered,
  MessageCircleQuestionMark,
  Smile,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { ArcadeBest } from "../types.ts";

export type ArcadeId = ArcadeBest | "board" | "top";
export interface ArcadeInfo {
  id: ArcadeId;
  name: string;
  rule: string;
  icon: LucideIcon;
  together: boolean;
  // The category whose dye colours this game.
  dye: string;
}
export const arcadeGames: ArcadeInfo[] = [
  {
    id: "emoji",
    name: "Emoji Guess",
    rule: "Read the emojis, spell the answer.",
    icon: Smile,
    together: false,
    dye: "feasts",
  },
  {
    id: "lightning",
    name: "Lightning",
    rule: "60 seconds. A wrong answer costs 3.",
    icon: Zap,
    together: false,
    dye: "history",
  },
  {
    id: "who",
    name: "Who Said It?",
    rule: "Match ten Bible verses to their speakers.",
    icon: MessageCircleQuestionMark,
    together: false,
    dye: "saints",
  },
  {
    id: "timeline",
    name: "Timeline",
    rule: "Put events in order. You have 3 lives.",
    icon: Clock,
    together: false,
    dye: "traditions",
  },
  {
    id: "word",
    name: "Daily Word",
    rule: "One word a day, six tries.",
    icon: Grid3x3,
    together: false,
    dye: "bible",
  },
  {
    id: "board",
    name: "Quiz Board",
    rule: "Pick a square, answer, score. 2–4 players or teams.",
    icon: LayoutGrid,
    together: true,
    dye: "symbols",
  },
  {
    id: "top",
    name: "Top Answers",
    rule: "Two teams fill the list. Three strikes and the others can steal.",
    icon: ListOrdered,
    together: true,
    dye: "history",
  },
];
export const arcadeGame = (id: string) => arcadeGames.find((g) => g.id === id);
