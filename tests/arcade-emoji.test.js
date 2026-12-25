import assert from "node:assert/strict";
import test from "node:test";
import { seeded } from "../src/daily.ts";
import {
  EMOJI_HINTS,
  EMOJI_ROUND,
  createEmoji,
  letterBank,
  lettersOf,
  puzzles,
  reduceEmoji,
} from "../src/arcade/emoji/emoji.ts";

const type = (game, text) =>
  [...text].reduce(
    (g, letter) => reduceEmoji(g, { type: "letter", letter }),
    game,
  );
const answer = (game) => lettersOf(game.puzzles[game.index].answer);

test("every letter bank holds its answer, in 12 to 16 tiles", () => {
  for (const { answer: text } of puzzles) {
    const bank = letterBank(text, seeded(text));
    assert.ok(bank.length >= 12 && bank.length <= 16 && bank.length % 2 === 0);
    const left = [...bank];
    for (const letter of lettersOf(text)) {
      const at = left.indexOf(letter);
      assert.notEqual(at, -1, text);
      left.splice(at, 1);
    }
  }
});

test("typing the answer solves each puzzle and ends the round", () => {
  let game = createEmoji(seeded("round"));
  assert.equal(game.puzzles.length, EMOJI_ROUND);
  for (let i = 0; i < EMOJI_ROUND; i++) {
    game = type(game, answer(game));
    assert.equal(game.phase, "solved");
    game = reduceEmoji(game, { type: "next" });
  }
  assert.equal(game.phase, "finished");
  assert.equal(game.solved, EMOJI_ROUND);
  assert.equal(game.streak, EMOJI_ROUND);
});

test("a full wrong answer is flagged and can be taken back", () => {
  let game = createEmoji(seeded("wrong"));
  const right = answer(game);
  const bank = game.banks[0];
  // Fill with the first tiles; if that happens to be right, use the last ones.
  const count = right.length;
  let tiles = bank.map((_, i) => i).slice(0, count);
  if (tiles.map((i) => bank[i]).join("") === right)
    tiles = bank.map((_, i) => i).slice(-count);
  for (const tile of tiles) game = reduceEmoji(game, { type: "tile", tile });
  assert.equal(game.phase, "play");
  assert.equal(game.wrong, true);
  assert.equal(reduceEmoji(game, { type: "tile", tile: tiles[0] }), game);
  game = reduceEmoji(game, { type: "box", box: 0 });
  assert.equal(game.boxes[0], null);
  assert.equal(game.wrong, false);
  game = reduceEmoji(game, { type: "back" });
  assert.equal(game.boxes[count - 1], null);
});

test("a tile is used once and unknown letters are ignored", () => {
  let game = createEmoji(seeded("tiles"));
  game = reduceEmoji(game, { type: "tile", tile: 3 });
  assert.equal(reduceEmoji(game, { type: "tile", tile: 3 }), game);
  assert.equal(reduceEmoji(game, { type: "tile", tile: 99 }), game);
  assert.equal(reduceEmoji(game, { type: "letter", letter: "#" }), game);
});

test("two hints fill right letters that stay put, whatever is in the boxes", () => {
  for (let n = 0; n < 60; n++) {
    let game = createEmoji(seeded(`hint-${n}`));
    const right = answer(game);
    // Half the runs start from boxes filled with misplaced tiles.
    if (n % 2)
      for (let tile = 0; tile < right.length - 1; tile++)
        game = reduceEmoji(game, { type: "tile", tile });
    for (let h = 0; h < EMOJI_HINTS; h++) {
      const before = game;
      game = reduceEmoji(game, { type: "hint" });
      if (before.phase !== "play") continue;
      assert.equal(game.hints, before.hints - 1);
      const box = game.locked.at(-1);
      assert.equal(game.banks[0][game.boxes[box]], right[box]);
      const used = game.boxes.filter((t) => t !== null);
      assert.equal(new Set(used).size, used.length);
    }
    assert.equal(reduceEmoji(game, { type: "hint" }), game);
    assert.equal(reduceEmoji(game, { type: "box", box: game.locked[0] }), game);
  }
});

test("showing the answer scores nothing and ends the streak", () => {
  let game = createEmoji(seeded("show"));
  game = reduceEmoji(type(game, answer(game)), { type: "next" });
  game = reduceEmoji(game, { type: "show" });
  assert.equal(game.phase, "shown");
  assert.equal(game.solved, 1);
  assert.equal(game.streak, 0);
});

test("the next round starts with puzzles not just seen", () => {
  const seen = createEmoji(seeded("a")).puzzles.map((p) => p.id);
  const next = createEmoji(seeded("a"), seen).puzzles.map((p) => p.id);
  assert.ok(next.every((id) => !seen.includes(id)));
});
