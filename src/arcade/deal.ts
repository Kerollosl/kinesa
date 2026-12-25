import type { Random } from "../types.ts";

export function shuffle<T>(list: readonly T[], random: Random = Math.random) {
  const dealt = [...list];
  for (let i = dealt.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [dealt[i], dealt[j]] = [dealt[j], dealt[i]];
  }
  return dealt;
}

// A copy with one entry replaced.
export const withAt = <T>(list: readonly T[], at: number, value: T) =>
  list.map((item, i) => (i === at ? value : item));

// `count` entries in a random order, taking ones not in `seen` first.
export function deal<T extends { id: string }>(
  list: readonly T[],
  count: number,
  random: Random = Math.random,
  seen: readonly string[] = [],
) {
  const mixed = shuffle(list, random);
  return [
    ...mixed.filter((item) => !seen.includes(item.id)),
    ...mixed.filter((item) => seen.includes(item.id)),
  ].slice(0, count);
}
