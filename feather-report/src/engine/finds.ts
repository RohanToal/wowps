import { COMMON, conversationsIn, countWords, LAUGH, LINK, LOVE, QUESTION, SORRY, WORD } from "./stats";
import type { Chat, Message } from "./types";

/** Things worth finding in a chat that a computer can find. Messages are given by position. */

const MINUTE = 60_000;

/** Questions still waiting when the conversation ended: nobody else wrote for six hours at least. */
export function hanging({ messages }: Chat): number[] {
  const found: number[] = [];
  const runs = conversationsIn(messages);
  // The last conversation doesn't count. It may still get its answer.
  for (const [start, end] of runs.slice(0, -1)) {
    for (let i = end - 1; i >= start && messages[i].who === messages[end - 1].who; i--) {
      if (QUESTION.test(messages[i].text.replace(LINK, "")) && countWords(messages[i].text) > 1) {
        found.push(i);
        break;
      }
    }
  }
  return found;
}

/** Laughter and nothing much else. */
const onlyLaughs = (m: Message) => LAUGH.test(m.text) && countWords(m.text) <= 5;

/** Messages that made other people laugh, the best ones first. */
export function laughedAt({ messages }: Chat): { id: number; by: number[] }[] {
  const found = new Map<number, { by: Set<number>; force: number }>();
  messages.forEach((m, i) => {
    if (!onlyLaughs(m)) return;
    for (let k = i - 1; k >= Math.max(0, i - 6) && m.at - messages[k].at < 20 * MINUTE; k--) {
      const target = messages[k];
      if (target.who === m.who || onlyLaughs(target)) continue;
      const joke = found.get(k) ?? { by: new Set(), force: 0 };
      joke.by.add(m.who);
      joke.force = Math.max(joke.force, Math.min(m.text.length, 24));
      found.set(k, joke);
      break;
    }
  });
  return [...found]
    .sort(([a, x], [b, y]) => y.by.size - x.by.size || y.force - x.force || a - b)
    .map(([id, { by }]) => ({ id, by: [...by] }));
}

/** Who writes straight after whom, in either direction. The most often comes first. */
export function pairsIn({ messages }: Chat): { a: number; b: number; turns: number }[] {
  const turns = new Map<string, number>();
  for (let i = 1; i < messages.length; i++) {
    const [x, y] = [messages[i - 1], messages[i]];
    if (x.who === y.who || y.at - x.at > 30 * MINUTE) continue;
    const key = `${Math.min(x.who, y.who)}-${Math.max(x.who, y.who)}`;
    turns.set(key, (turns.get(key) ?? 0) + 1);
  }
  return [...turns]
    .map(([key, n]) => {
      const [a, b] = key.split("-").map(Number);
      return { a, b, turns: n };
    })
    .sort((x, y) => y.turns - x.turns);
}

export const saying = ({ messages }: Chat, what: "sorry" | "love"): number[] =>
  messages.flatMap((m, i) => ((what === "sorry" ? SORRY : LOVE).test(m.text) ? [i] : []));

const PLAN = /\b(?:we should|let'?s|shall we|who'?s in|are we still|how about|fancy a)\b/i;
/** Messages that propose something. English only: there is no short list of ways to do it in every language. */
export const plans = ({ messages }: Chat): number[] => messages.flatMap((m, i) => (PLAN.test(m.text.replace(/’/g, "'")) ? [i] : []));

const wordsIn = (text: string) => text.toLowerCase().replace(/’/g, "'").match(WORD) ?? [];
/** Near enough to the same word: "argue" and "arguing", "plan" and "plans". */
const alike = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && a.slice(0, Math.max(4, Math.min(a.length, b.length) - 2)) === b.slice(0, Math.max(4, Math.min(a.length, b.length) - 2)));

/** Messages that use the same words as a question, the closest first and no two from one conversation. */
export function mentioning({ messages, people }: Chat, question: string, most = 6): number[] {
  const names = new Set(people.flatMap((p) => wordsIn(p.name)));
  const sought = [...new Set(wordsIn(question))].filter((w) => w.length > 2 && !COMMON.has(w) && !names.has(w));
  if (!sought.length) return [];
  const uses = new Map<string, number[]>(sought.map((w) => [w, []]));
  messages.forEach((m, i) => {
    const said = wordsIn(m.text);
    for (const w of sought) if (said.some((s) => alike(s, w))) uses.get(w)!.push(i);
  });
  const score = new Map<number, number>();
  for (const ids of uses.values()) {
    // A word that turns up everywhere says little about any one place.
    const worth = Math.log((messages.length + 1) / (ids.length + 1));
    for (const id of ids) score.set(id, (score.get(id) ?? 0) + worth);
  }
  const runs = conversationsIn(messages);
  const taken = new Set<number>();
  const best: number[] = [];
  for (const [id] of [...score].sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
    const run = runs.findIndex(([, end]) => id < end);
    if (taken.has(run)) continue;
    taken.add(run);
    best.push(id);
    if (best.length === most) break;
  }
  return best.sort((a, b) => a - b);
}
