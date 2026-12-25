import type { ArcadeInfo } from "./games.ts";
import type { CueName } from "../sound.ts";

// What the app lends to whichever arcade game is open.
export interface ArcadeProps {
  info: ArcadeInfo;
  best: number;
  // A dialog is open or the tab is hidden: clocks and keys wait.
  paused: boolean;
  // XP and category progress for one right answer.
  onCorrect: (category: string, streak: number) => void;
  // Keeps a result; true when it beats the old best.
  onBest: (score: number) => boolean;
  play: (cue: CueName) => void;
  onToast: (text: string) => void;
  // A save did not go through.
  onUnsaved: () => void;
  onExit: () => void;
  // Trivia questions shown lately on this device, and one to add.
  recent: () => string[];
  onSeen: (id: string) => void;
}
