import { startsEarlier } from "./files";
import type { Material } from "./material";
import { conversationsIn, countWords, DAY, duration, type Stats } from "./stats";
import type { Chat, Message } from "./types";

/** A few messages worth stopping at, shown while the report is being written. */
export interface Moment {
  /** Positions in the chat, first and last. */
  from: number;
  to: number;
  /** What Frank mutters when no model is there to do it. */
  note: string;
}

const HOUR = 3_600_000;
const readable = (m: Message | undefined): m is Message =>
  !!m && m.kind === "text" && m.text.length > 1 && m.text.length < 260 && !/https?:\/\//.test(m.text);

/** Picks up to `most` moments, spread over the chat and in order. */
export function findMoments(chat: Chat, stats: Stats, most = 9): Moment[] {
  const { messages, people } = chat;
  const name = (i: number) => people[messages[i].who].name;
  const found: (Moment & { score: number })[] = [];
  const add = (from: number, to: number, score: number, note: string) => found.push({ from, to, score, note });

  const opening = messages.findIndex(readable);
  if (!startsEarlier(chat.cut) && opening >= 0 && opening < 20) add(opening, Math.min(opening + 1, messages.length - 1), 9, "So this is how it started.");

  const { silence } = stats;
  if (silence && silence.days >= 3 && readable(messages[silence.id])) {
    add(silence.id - 1, silence.id, 10, `${silence.days} days of nothing. Then this.`);
  }

  const runs = conversationsIn(messages);
  for (const [start, end] of runs) {
    // Someone writing again into silence, before anyone has answered.
    for (let i = start + 1; i < end && messages[i].who === messages[start].who; i++) {
      const gap = messages[i].at - messages[i - 1].at;
      if (gap > 2 * HOUR && readable(messages[i - 1]) && readable(messages[i])) {
        add(i - 1, i, 6, `${duration(gap / 60_000)} later, still nobody. ${name(i)} tries again.`);
      }
    }
  }
  for (let i = 1; i < messages.length; i++) {
    const [a, b] = [messages[i - 1], messages[i]];
    if (!readable(b)) continue;
    const gap = b.at - a.at;
    const hour = new Date(b.at).getUTCHours();
    if (readable(a) && a.who !== b.who) {
      const long = countWords(a.text);
      const short = countWords(b.text);
      if (long >= 30 && short <= 2) add(i - 1, i, 6 + long / 40, `${long} words. ${short === 1 ? "One word" : "Two words"} back.`);
      if (/[?？]\s*$/.test(a.text) && gap > 3 * HOUR && gap < 2 * DAY && short < 25) {
        add(i - 1, i, 5 + Math.min(3, gap / (12 * HOUR)), `A question. ${duration(gap / 60_000)}. An answer, sort of.`);
      }
    }
    if (hour >= 2 && hour < 5 && countWords(b.text) > 5) add(i, i, 4.5, "Nobody writes anything sensible at this hour.");
    if (/\b(sorry|apolog)/i.test(b.text) && countWords(b.text) > 4) add(i, i, 4.8, "Noted. I'll check whether it stuck.");
    if (/\bpromise\b/i.test(b.text)) add(i, i, 5.4, "A promise. I'm writing the date down.");
    if (/\b(i'?m|it'?s) fine\b/i.test(b.text)) add(i, i, 5.6, "Fine. Of course.");
    if (/\bon my way\b|\b(5|five) min/i.test(b.text)) add(i, i, 4.6, "I have seen this sentence before. Often.");
    if (/\bwe should\b/i.test(b.text)) add(i, i, 4.4, "“We should.” Let's see if we did.");
    if (/[?!]{3,}/.test(b.text)) add(i, i, 4.2, "That's a lot of punctuation for a weekday.");
  }

  const longest = runs.reduce((best, run) => (run[1] - run[0] > best[1] - best[0] ? run : best), runs[0] ?? [0, 0]);
  if (longest[1] - longest[0] > 80) {
    const at = messages.findIndex((m, i) => i >= longest[0] && readable(m));
    if (at >= 0) add(at, at, 5, `This goes on for ${longest[1] - longest[0]} messages. I counted.`);
  }

  // One from each stretch of the chat, never the same joke twice.
  const chosen: Moment[] = [];
  const stretches = new Set<number>();
  const jokes = new Set<string>();
  for (const { score, ...m } of found.sort((a, b) => b.score - a.score)) {
    void score;
    const stretch = Math.floor((m.from / messages.length) * most);
    const joke = m.note.replace(/[\d“”]+/g, "").split(" ").slice(-3).join(" ");
    if (stretches.has(stretch) || jokes.has(joke)) continue;
    stretches.add(stretch);
    jokes.add(joke);
    chosen.push(m);
    if (chosen.length === most) break;
  }
  return chosen.sort((a, b) => a.from - b.from);
}

/** The same for everything a report is written from: a few from each chat. */
export const momentsIn = ({ parts }: Material, most = 9): Moment[] =>
  parts.flatMap((p) => findMoments(p.chat, p.stats, Math.ceil(most / parts.length)).map((m) => ({ ...m, from: m.from + p.from, to: m.to + p.from })));
