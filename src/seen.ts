import { questions } from "./data.ts";
import { readSaved, saveLocal } from "./engine.ts";

// Questions this device has shown lately, oldest first, so the next game can
// start with ones the player has not just seen. It lives under its own key,
// apart from the saved match: `game.used` only ever lists that game's questions.
const KEY = "kinesa-seen";
export const SEEN_VERSION = 1;
export const SEEN_LIMIT = 200;

// Adds one question as the newest; a repeat moves up, the oldest fall off.
export const rememberSeen = (seen: string[], id: string) =>
  [...seen.filter((other) => other !== id), id].slice(-SEEN_LIMIT);

// The saved ring is untrusted JSON: only known questions are kept, once each.
// A device with no ring yet (or one this build cannot read) starts empty.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function restoreSeen(value: any): string[] {
  if (!value || value.version !== SEEN_VERSION || !Array.isArray(value.ids))
    return [];
  return value.ids
    .filter((id: unknown) => questions.some((q) => q.id === id))
    .reduce(rememberSeen, []);
}

export const loadSeen = () => restoreSeen(readSaved(KEY, null));
export const saveSeen = (seen: string[]) =>
  saveLocal(KEY, { version: SEEN_VERSION, ids: seen });
