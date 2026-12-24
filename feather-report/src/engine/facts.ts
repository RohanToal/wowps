import { missingFiles } from "./files";
import { hanging, laughedAt, pairsIn } from "./finds";
import type { Part } from "./material";
import { countWords, duration, longDate, percent, shortDate, thousands, type Stats } from "./stats";
import type { Chat, Cut } from "./types";

/** Why this may not be the whole chat. */
function notAll(cut: Cut): string {
  if (cut.why === "part") {
    const lost = [
      missingFiles(cut)[0] === 1 && "the latest messages, so this isn't how things stand now",
      cut.full && "the oldest, so don't call this the beginning",
    ].filter(Boolean);
    return `Some of this chat is missing: it came in several files, and not all of them were there.${lost.length ? ` That includes ${lost.join(", and ")}.` : ""}`;
  }
  const why = cut.why === "most" ? `An export only holds the latest ${thousands(cut.most)} or so` : "The export covers exactly one year";
  return `The chat may well be older than its first message here. ${why}, so don't call this the beginning.`;
}

/**
 * The counts, in plain words. The writer is given these so it never has to count for itself,
 * and any number it prints is checked against them. `from` is where the chat's own numbering starts.
 */
export function facts(chat: Chat, stats: Stats, from = 0): string[] {
  const name = (id: number) => chat.people[id].name;
  const number = (id: number) => `#${from + id + 1}`;
  const out: string[] = [
    `${thousands(stats.total)} messages from ${shortDate(stats.from)} to ${shortDate(stats.to)}: ${thousands(stats.daysSpanned)} days, with messages on ${thousands(stats.daysActive)} of them. Longest run of days in a row: ${stats.longestStreak}.`,
    `${thousands(stats.conversations)} separate conversations. A new one starts after six quiet hours, or after two days if nobody had answered.`,
    `Busiest day: ${longDate(stats.busiest.day)}, ${thousands(stats.busiest.count)} messages.`,
  ];
  if (stats.silence && stats.silence.days >= 2) {
    out.push(
      `Longest silence: ${stats.silence.days} days, ${shortDate(stats.silence.from)} to ${shortDate(stats.silence.to)}. ${name(stats.silence.brokenBy)} broke it with ${number(stats.silence.id)}.`,
    );
  }
  if (chat.cut) out.push(notAll(chat.cut));
  for (const [a, b] of chat.holes ?? []) {
    out.push(`There are messages missing between ${shortDate(a)} and ${shortDate(b)}. That was no silence: nobody has a copy of that part.`);
  }
  const quiet = stats.people.length > 14 ? stats.people.slice(14) : [];
  for (const p of stats.people.slice(0, 14)) {
    if (!p.messages) continue;
    const parts = [
      `${thousands(p.messages)} messages (${percent(p.share)})`,
      `${thousands(p.words)} words`,
      `started ${p.started} conversations`,
      p.answered > 0 && `was first to answer in ${p.answered}`,
      p.replyMinutes !== null && `usually takes ${duration(p.replyMinutes)} to answer when the other one starts`,
      p.chased > 0 && `wrote again after an hour or more with no answer: ${p.chased}`,
      p.questions > 0 && `${p.questions} messages with a question mark`,
      p.laughs > 0 && `laughed in ${p.laughs}`,
      p.sorries > 0 && `said sorry in ${p.sorries}`,
      p.loves > 0 && `said "love you" in ${p.loves}`,
      p.photos > 0 && `${p.photos} photos or videos`,
      p.voice > 0 && `${p.voice} voice notes`,
      p.stickers > 0 && `${p.stickers} stickers or GIFs`,
      p.deleted > 0 && `deleted ${p.deleted}`,
      p.empty > 0 && `${thousands(p.empty)} that are empty in the export${chat.source === "whatsapp" ? " (a call, the first of several photos sent together, or something to be seen once: it does not say which)" : ""}`,
      p.nights > 0 && `${p.nights} sent between midnight and 5am`,
      p.longest && p.longest.words > 40 && `longest message ${number(p.longest.id)} at ${p.longest.words} words`,
      p.emojis.length > 0 && `top emoji ${p.emojis.slice(0, 4).map(([e, c]) => `${e} ${c}`).join(", ")}`,
      p.favourites.length > 0 && `words they use more than others: ${p.favourites.map(([w, c]) => `${w} (${c})`).join(", ")}`,
      p.repeats.length > 0 && `sends again and again: ${p.repeats.map(([t, c]) => `"${t}" (${c})`).join(", ")}`,
    ].filter(Boolean);
    out.push(`${name(p.who)}: ${parts.join("; ")}.`);
  }
  if (quiet.length) out.push(`${quiet.length} more people wrote ${thousands(quiet.reduce((s, p) => s + p.messages, 0))} messages between them.`);

  const pairs = chat.people.length > 2 ? pairsIn(chat).slice(0, 10) : [];
  if (pairs.length > 1) out.push(`Who writes straight after whom: ${pairs.map((p) => `${name(p.a)} and ${name(p.b)} ${p.turns}`).join(", ")}.`);
  const waiting = hanging(chat);
  if (waiting.length) {
    const by = tally(waiting.map((id) => chat.messages[id].who)).map(([id, n]) => `${name(id)} ${n}`);
    // The longer questions are the ones that meant something.
    const telling = [...waiting].sort((a, b) => countWords(chat.messages[b].text) - countWords(chat.messages[a].text)).slice(0, 12);
    out.push(
      `Questions nobody had answered when the conversation ended: ${waiting.length} (${by.slice(0, 6).join(", ")}). For example ${telling.sort((a, b) => a - b).map(number).join(", ")}.`,
    );
  }
  const funny = laughedAt(chat).slice(0, 8);
  if (funny.length > 2) out.push(`Messages that got a laugh: ${funny.map((f) => `${number(f.id)} (${name(chat.messages[f.id].who)})`).join(", ")}.`);

  stats.thirds?.forEach((era, i) => {
    const people = stats.people
      .filter((p) => p.share >= 0.05)
      .slice(0, 6)
      .map((p) => {
        const reply = era.replyMinutes[p.who];
        return `${name(p.who)} ${percent(era.shares[p.who])} of messages, started ${era.started[p.who]} conversations${reply === null ? "" : `, takes ${duration(reply)} to answer`}`;
      });
    out.push(
      `${["First", "Middle", "Last"][i]} third, ${shortDate(era.from)} to ${shortDate(era.to)}: ${era.perDay.toFixed(1)} messages a day; ${people.join("; ")}.`,
    );
  });
  return out;
}

const tally = <T>(list: T[]): [T, number][] => {
  const counts = new Map<T, number>();
  for (const x of list) counts.set(x, (counts.get(x) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
};

/** One person in several chats, in figures that can be compared: big chats and small ones alike. */
export function compared(parts: Part[]): string[] {
  return parts.map(({ chat, stats, name }) => {
    const me = stats.people[chat.me];
    const in100 = (n: number) => Math.round((n / Math.max(me.messages, 1)) * 100);
    const started = me.started / Math.max(stats.conversations, 1);
    return `${chat.people[chat.me].name} in ${name}: ${percent(me.share)} of the messages, where an even share would be ${percent(1 / chat.people.length)}; started ${percent(started)} of the conversations${me.replyMinutes === null ? "" : `; usually takes ${duration(me.replyMinutes)} to answer`}; ${(me.words / Math.max(me.messages, 1)).toFixed(1)} words a message. In every 100 of their messages: ${in100(me.questions)} have a question mark, ${in100(me.laughs)} laugh, ${in100(me.sorries)} say sorry, ${in100(me.nights)} are sent between midnight and 5am.`;
  });
}
