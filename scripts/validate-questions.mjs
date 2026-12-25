// Validates the question bank: run with `npm run validate:questions` (also part of `npm test`).
import { readFileSync } from "node:fs";
import { categories } from "../src/data.ts";

const MIN_PER_CATEGORY = Number(process.env.KINESA_MIN_PER_CATEGORY ?? 20);
const DIFFICULTIES = ["easy", "medium", "hard"];
const ids = new Set(categories.map((c) => c.id));
const errors = [];
const load = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const norm = (text) => text.trim().toLowerCase().replace(/\s+/g, " ");

function check(list, file, { shipped }) {
  if (!Array.isArray(list)) return errors.push(`${file}: expected an array`);
  const seen = new Set();
  const seenQuestions = new Map();
  list.forEach((q, n) => {
    const at = `${file} #${n} (${q?.id ?? "no id"})`;
    const fail = (message) => errors.push(`${at}: ${message}`);
    if (!q || typeof q !== "object") return fail("not an object");
    if (typeof q.id !== "string" || !/^[a-z]+-\d+$/.test(q.id))
      fail("id must look like category-number");
    else if (seen.has(q.id)) fail("duplicate id");
    seen.add(q.id);
    if (!ids.has(q.category)) fail(`unknown category "${q.category}"`);
    else if (!q.id?.startsWith(`${q.category}-`))
      fail("id does not match its category");
    if (!DIFFICULTIES.includes(q.difficulty))
      fail(`difficulty must be one of ${DIFFICULTIES.join(", ")}`);
    if (typeof q.question !== "string" || q.question.trim().length < 8)
      fail("question is missing");
    else if (q.question.length > 160)
      fail("question is longer than 160 characters");
    else {
      const key = norm(q.question);
      if (seenQuestions.has(key))
        fail(`same question text as ${seenQuestions.get(key)}`);
      seenQuestions.set(key, q.id);
    }
    if (!Array.isArray(q.options) || q.options.length !== 4)
      fail("needs exactly four options");
    else {
      if (q.options.some((o) => typeof o !== "string" || !o.trim()))
        fail("options must be non-empty text");
      else if (new Set(q.options.map(norm)).size !== 4)
        fail("options must all be different");
      if (q.options.some((o) => /\b(all|none) of the above\b/i.test(o)))
        fail("no all/none of the above");
    }
    if (
      !Number.isInteger(q.answerIndex) ||
      q.answerIndex < 0 ||
      q.answerIndex > 3
    )
      fail("answerIndex must be 0–3 (exactly one correct option)");
    if (typeof q.explanation !== "string" || q.explanation.trim().length < 20)
      fail("explanation is missing");
    if (typeof q.source !== "string" || q.source.trim().length < 4)
      fail("source is missing");
    if (shipped) {
      if (q.confidence === "review" || /\bTODO\b/i.test(JSON.stringify(q)))
        fail("flagged for review: move it to review-queue.json until checked");
      const extra = Object.keys(q).filter(
        (k) =>
          ![
            "id",
            "category",
            "difficulty",
            "question",
            "options",
            "answerIndex",
            "explanation",
            "source",
          ].includes(k),
      );
      if (extra.length) fail(`unexpected fields: ${extra.join(", ")}`);
    }
  });
  return seen;
}

const bank = load("../src/content/questions.json");
const queue = load("../src/content/review-queue.json");
const shippedIds = check(bank, "questions.json", { shipped: true });
const queuedIds = check(queue, "review-queue.json", { shipped: false });
for (const id of queuedIds)
  if (shippedIds.has(id))
    errors.push(`review-queue.json: ${id} is also in questions.json`);

// The arcade's own content. Every entry needs a source; `rules` holds what is
// particular to each file.
const filled = (text, min = 1) =>
  typeof text === "string" && text.trim().length >= min;
function checkArcade(name, prefix, fields, min, rules) {
  const file = `${name}.json`;
  const list = load(`../src/content/${file}`);
  if (!Array.isArray(list)) {
    errors.push(`${file}: expected an array`);
    return 0;
  }
  if (list.length < min)
    errors.push(`${file}: ${list.length} entries, needs at least ${min}`);
  const seen = new Set();
  list.forEach((entry, n) => {
    const fail = (message) =>
      errors.push(`${file} #${n} (${entry?.id ?? "no id"}): ${message}`);
    if (!entry || typeof entry !== "object") return fail("not an object");
    if (
      !filled(entry.id) ||
      !new RegExp(`^${prefix}-[a-z0-9-]+$`).test(entry.id)
    )
      fail(`id must start with ${prefix}-`);
    else if (seen.has(entry.id)) fail("duplicate id");
    seen.add(entry.id);
    if (!filled(entry.source, 4)) fail("source is missing");
    if ("confidence" in entry || /\bTODO\b/i.test(JSON.stringify(entry)))
      fail("flagged for review: move it to arcade-review-queue.json");
    const extra = Object.keys(entry).filter(
      (k) => !["id", "source", ...fields].includes(k),
    );
    if (extra.length) fail(`unexpected fields: ${extra.join(", ")}`);
    if (fields.includes("category") && !ids.has(entry.category))
      fail(`unknown category "${entry.category}"`);
    rules(entry, fail, list, n);
  });
  return list.length;
}
const unique = (list, n, key) =>
  list.findIndex((other) => norm(other[key] ?? "") === norm(list[n][key])) ===
  n;
const arcade = {
  emoji: checkArcade(
    "emoji",
    "emoji",
    ["category", "emoji", "answer", "kind", "explanation"],
    40,
    (p, fail, list, n) => {
      if (!filled(p.emoji) || !/^[^A-Za-z]+$/.test(p.emoji))
        fail("emoji must hold only emoji");
      if (!filled(p.answer) || !/^[A-Z]+(?:[ ’][A-Z]+)*$/.test(p.answer))
        return fail("answer must be capital words");
      if (!unique(list, n, "answer")) fail("repeated answer");
      // What fits the letter boxes and tile bank on a 360px phone.
      const letters = p.answer.replace(/[^A-Z]/g, "").length;
      if (letters < 4 || letters > 14) fail("answer needs 4 to 14 letters");
      if (p.answer.split(" ").some((word) => word.length > 10))
        fail("no word may be longer than 10");
      if (!filled(p.kind)) fail("kind is missing");
      if (!filled(p.explanation, 20)) fail("explanation is missing");
    },
  ),
  quotes: checkArcade(
    "quotes",
    "quote",
    ["category", "quote", "speaker", "others", "explanation"],
    40,
    (q, fail, list, n) => {
      if (!filled(q.quote, 10)) return fail("quote is missing");
      if (q.quote.length > 120) fail("quote is longer than 120 characters");
      if (!unique(list, n, "quote")) fail("repeated quote");
      if (
        !Array.isArray(q.others) ||
        q.others.length !== 3 ||
        ![q.speaker, ...q.others].every((name) => filled(name)) ||
        new Set([q.speaker, ...q.others].map(norm)).size !== 4
      )
        fail("needs a speaker and three different others");
      if (!filled(q.explanation, 20)) fail("explanation is missing");
      if (!/\((?:World English Bible|paraphrase)\)$/.test(q.source))
        fail("source must name the translation, or say paraphrase");
    },
  ),
  events: checkArcade(
    "events",
    "event",
    ["order", "category", "text", "when"],
    40,
    (e, fail, list, n) => {
      // The file is the timeline: one agreed order, no ties.
      if (e.order !== n + 1) fail("order must follow the file, from 1");
      if (!filled(e.text, 8) || e.text.length > 60)
        fail("text must be 8 to 60 characters");
      else if (!unique(list, n, "text")) fail("repeated text");
      const year = (when) => Number(/\d+/.exec(when ?? "")?.[0] ?? NaN);
      if ("when" in e && !(year(e.when) > 0)) fail("when must hold a year");
      if (n && year(list[n - 1].when) >= year(e.when))
        fail("dated earlier than the event before it");
    },
  ),
  words: checkArcade(
    "words",
    "word",
    ["category", "word", "clue"],
    100,
    (w, fail, list, n) => {
      if (!/^[A-Z]{4,7}$/.test(w.word ?? ""))
        return fail("word must be 4 to 7 capital letters");
      if (!unique(list, n, "word")) fail("repeated word");
      if (!filled(w.clue, 8)) fail("clue is missing");
      else if (new RegExp(`\\b${w.word}\\b`, "i").test(w.clue))
        fail("the clue gives the word away");
    },
  ),
  "top-answers": checkArcade(
    "top-answers",
    "list",
    ["prompt", "answers"],
    20,
    (l, fail, list, n) => {
      if (!filled(l.prompt, 10)) return fail("prompt is missing");
      if (!unique(list, n, "prompt")) fail("repeated prompt");
      if (/survey|people said|100 people/i.test(l.prompt))
        fail("lists are facts, not surveys");
      if (
        !Array.isArray(l.answers) ||
        l.answers.length < 4 ||
        l.answers.length > 12
      )
        return fail("needs 4 to 12 answers");
      if (
        l.answers.some(
          (a) => !filled(a?.text) || ("also" in a && !filled(a.also)),
        ) ||
        new Set(l.answers.map((a) => norm(a.text))).size !== l.answers.length
      )
        fail("answers must be filled and all different");
    },
  ),
};
const waiting = load("../src/content/arcade-review-queue.json");
for (const [n, e] of waiting.entries())
  if (![e?.id, e?.game, e?.source, e?.reviewNote].every((t) => filled(t)))
    errors.push(
      `arcade-review-queue.json #${n}: needs id, game, source and reviewNote`,
    );

const counts = Object.fromEntries(
  categories.map((c) => [c.id, { total: 0, easy: 0, medium: 0, hard: 0 }]),
);
for (const q of bank)
  if (counts[q.category]) {
    counts[q.category].total++;
    counts[q.category][q.difficulty] =
      (counts[q.category][q.difficulty] || 0) + 1;
  }
for (const [id, c] of Object.entries(counts))
  if (c.total < MIN_PER_CATEGORY)
    errors.push(
      `${id}: ${c.total} questions, needs at least ${MIN_PER_CATEGORY}`,
    );
const answers = [0, 1, 2, 3].map(
  (i) => bank.filter((q) => q.answerIndex === i).length,
);

console.log(`Question bank: ${bank.length} shipped, ${queue.length} in review`);
for (const [id, c] of Object.entries(counts))
  console.log(
    `  ${id.padEnd(11)} ${String(c.total).padStart(3)}  (easy ${c.easy}, medium ${c.medium}, hard ${c.hard})`,
  );
console.log(`  answer positions A–D: ${answers.join(" / ")}`);
console.log(
  `Arcade: ${Object.entries(arcade)
    .map(([name, count]) => `${count} ${name}`)
    .join(", ")}, ${waiting.length} in review`,
);
if (errors.length) {
  console.error(`\n${errors.length} problem(s):`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}
console.log("✓ question bank is valid");
