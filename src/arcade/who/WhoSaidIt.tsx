import { useEffect, useRef, useState } from "react";
import QuestionView, {
  RevealSheet,
} from "../../components/play/QuestionView.tsx";
import { categories } from "../../data.ts";
import { Finish, Intro, QuestionTop, useRound } from "../Shell.tsx";
import { WHO_ROUND, createWho, reduceWho } from "./who.ts";
import type { ArcadeProps } from "../host.ts";

export default function WhoSaidIt(props: ArcadeProps) {
  const [round, setRound] = useState(0);
  const seen = useRef<string[]>([]);
  const start = () => setRound((n) => n + 1);
  if (!round)
    return (
      <Intro
        info={props.info}
        best={props.best}
        onStart={start}
        onExit={props.onExit}
      />
    );
  return <Round key={round} {...props} seen={seen.current} onAgain={start} />;
}

function Round({
  info,
  onCorrect,
  onBest,
  play,
  onExit,
  onAgain,
  seen,
}: ArcadeProps & { seen: string[]; onAgain: () => void }) {
  const [isBest, setIsBest] = useState(false);
  const [game, step] = useRound(
    reduceWho,
    () => createWho(Math.random, seen),
    (next, before) => {
      if (next.phase === "finished") {
        setIsBest(onBest(next.score));
        play("finish");
      } else if (next.phase === "reveal") {
        const right = next.score > before.score;
        if (right) onCorrect(next.questions[next.index].category, next.streak);
        play(right ? (next.streak >= 3 ? "streak" : "correct") : "wrong");
      }
    },
  );
  const question = game.questions[game.index];
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    seen.push(question.id);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [question.id, seen]);
  if (game.phase === "finished")
    return (
      <Finish
        info={info}
        title={`${game.score} of ${WHO_ROUND}`}
        note="Speakers matched"
        isBest={isBest}
        happy={game.score >= WHO_ROUND / 2}
        kind="ox"
        missed={game.missed}
        onAgain={onAgain}
        onExit={onExit}
      />
    );
  const right = game.choice === question.correct;
  // The question screen in this game's dye rather than the category's.
  const category = {
    ...categories.find((c) => c.id === question.category)!,
    ...(({ color, ink, pale }) => ({ color, ink, pale }))(
      categories.find((c) => c.id === info.dye)!,
    ),
  };
  return (
    <div data-game={info.id}>
      <QuestionView
        question={question}
        category={category}
        label="Who said it?"
        phase={game.phase}
        choice={game.choice}
        celebrate={right}
        onAnswer={(choice) => step({ type: "answer", choice })}
        top={
          <QuestionTop onExit={onExit}>
            <span className="qv-count">
              {game.index + 1}
              <small>/{WHO_ROUND}</small>
            </span>
          </QuestionTop>
        }
        timer={
          <span className="qv-count arcade-score">
            {game.score} <small>right</small>
          </span>
        }
        sheet={
          <RevealSheet
            ref={sheet}
            tone={right ? "good" : "bad"}
            title={right ? "Correct!" : "Not quite"}
            kind="ox"
            question={question}
            action={game.index + 1 < WHO_ROUND ? "Next" : "See results"}
            onAction={() => step({ type: "next" })}
          />
        }
      />
    </div>
  );
}
