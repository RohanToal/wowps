import { findMoments } from "./moments";
import { duration, longDate, percent, shortDate, thousands, type Stats } from "./stats";
import type { Chat } from "./types";

/**
 * A report made from numbers alone, for a copy of the app that has no API key.
 * It is written in the same marks as a real one, and it says what it is.
 */
export function countedReport(chat: Chat, stats: Stats): string {
  const name = (id: number) => (id === chat.me ? "you" : chat.people[id].name);
  const Name = (id: number) => (id === chat.me ? "You" : chat.people[id].name);
  const does = (id: number, you: string, they: string) => (id === chat.me ? you : they);
  const ranked = stats.people.filter((p) => p.messages > 0).sort((a, b) => b.messages - a.messages);
  const [first, second] = ranked;
  const pair = ranked.length === 2;
  const out: string[] = [
    `TITLE: ${thousands(stats.total)} messages, counted`,
    `DEK: Nobody has read this chat yet. This is what can be said from the numbers alone.`,
    ``,
    `## Who does the talking`,
    ``,
    pair && Math.abs(first.share - 0.5) < 0.04
      ? `It's close to even: ${percent(first.share)} ${name(first.who)}, ${percent(second.share)} ${name(second.who)}. Chats are almost never this fair.`
      : `${Name(first.who)} ${does(first.who, "send", "sends")} ${percent(first.share)} of the messages. ${Name(second.who)} ${does(second.who, "are", "is")} next with ${percent(second.share)}.`,
    ``,
    `[[chart | balance]]`,
    ``,
  ];

  const starters = [...ranked].sort((a, b) => b.started - a.started);
  out.push(
    `## Who writes first`,
    ``,
    `There are ${thousands(stats.conversations)} separate conversations in here. ${Name(starters[0].who)} started ${thousands(starters[0].started)} of them.`,
  );
  const [slow, quick] = [...ranked].filter((p) => p.replyMinutes !== null).sort((a, b) => b.replyMinutes! - a.replyMinutes!);
  if (slow && quick) {
    out.push(
      `When someone else starts, ${name(slow.who)} usually ${does(slow.who, "take", "takes")} ${duration(slow.replyMinutes!)} to answer. ${Name(quick.who)} ${does(quick.who, "take", "takes")} ${duration(quick.replyMinutes!)}.`,
    );
  }
  out.push(``, `[[chart | starters]]`, ``);
  if (slow && quick) out.push(`[[chart | replies]]`, ``);

  const night = [...ranked].sort((a, b) => b.nights - a.nights)[0];
  out.push(
    `## When it happens`,
    ``,
    `The busiest day was ${longDate(stats.busiest.day)}, with ${thousands(stats.busiest.count)} messages.${night.nights > 4 ? ` Between midnight and five in the morning, the one still typing is ${night.who === chat.me ? "you" : chat.people[night.who].name}: ${thousands(night.nights)} messages.` : ""}`,
    ``,
    `[[chart | clock]]`,
    ``,
  );
  if (stats.timeline.buckets.length >= 3) out.push(`[[chart | timeline]]`, ``);

  const { silence } = stats;
  if (silence && silence.days >= 3) {
    out.push(
      `## The longest silence`,
      ``,
      `${silence.days} days, from ${shortDate(silence.from)} to ${shortDate(silence.to)}. ${Name(silence.brokenBy)} broke it.`,
      ``,
      `[[${silence.id}-${silence.id + 1}]]`,
      ``,
    );
  }

  const quirks = ranked.slice(0, 8).flatMap((p) => {
    const bits = [
      p.favourites.length > 1 &&
        `${does(p.who, "lean", "leans")} on ${p.favourites.slice(0, 3).map(([w]) => `“${w}”`).join(", ")}`,
      p.repeats[0] && `${does(p.who, "have", "has")} sent “${p.repeats[0][0]}” ${p.repeats[0][1]} times`,
      p.sorries > 2 && `${does(p.who, "say", "says")} sorry in ${p.sorries} messages`,
      p.emojis[0] && p.emojis[0][1] > 4 && `${does(p.who, "reach", "reaches")} for ${p.emojis[0][0]} most`,
    ].filter(Boolean);
    return bits.length ? [`${Name(p.who)} ${bits.slice(0, 2).join(" and ")}.`] : [];
  });
  if (quirks.length) out.push(`## Habits`, ``, quirks.join(" "), ``);

  const moments = findMoments(chat, stats, 6).filter((m) => m.from !== silence?.id && m.from + 1 !== silence?.id);
  if (moments.length > 1) {
    out.push(`## A few places worth reading again`, ``);
    for (const m of moments.slice(0, 5)) out.push(`[[${m.from + 1}-${m.to + 1} | ${m.note}]]`, ``);
  }
  out.push(
    `[[verdict | That is as far as counting goes. It can't tell you why anyone went quiet, or whether "fine" was fine. For that, someone has to read it.]]`,
  );
  return out.join("\n");
}
