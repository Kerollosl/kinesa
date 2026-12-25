import { Suspense, lazy } from "react";
import type { ComponentType } from "react";
import type { ArcadeId } from "./games.ts";
import type { ArcadeProps } from "./host.ts";

// Each game is its own download, fetched when it is first opened.
const SCREENS: Record<ArcadeId, ComponentType<ArcadeProps>> = {
  emoji: lazy(() => import("./emoji/EmojiGuess.tsx")),
  lightning: lazy(() => import("./lightning/Lightning.tsx")),
  who: lazy(() => import("./who/WhoSaidIt.tsx")),
  timeline: lazy(() => import("./timeline/Timeline.tsx")),
  word: lazy(() => import("./word/DailyWord.tsx")),
  board: lazy(() => import("./board/QuizBoard.tsx")),
  top: lazy(() => import("./top/TopAnswers.tsx")),
};

export default function Arcade(props: ArcadeProps) {
  const Screen = SCREENS[props.info.id];
  return (
    <Suspense
      fallback={
        <p className="arcade-loading" role="status">
          Loading…
        </p>
      }
    >
      <Screen {...props} />
    </Suspense>
  );
}
