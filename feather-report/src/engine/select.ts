import type { Part } from "./material";
import { clock, conversationsIn, dayOf, longDate, shortDate, thousands } from "./stats";
import type { Chat, Message, MessageKind } from "./types";

const PIECE = 120; // a busy group never stops talking, so long conversations are cut into pieces
const LONGEST_MESSAGE = 1200;

export interface Transcript {
  text: string;
  shown: number;
  skipped: number;
  /** From this message on, nothing was left out. */
  unbrokenFrom: number;
}

/** Close enough to plan with. Latin text runs near four characters a token, other scripts near one. */
export function roughTokens(text: string): number {
  let other = 0;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) > 0x24f) other++;
  return Math.ceil((text.length - other) / 3.7 + other * 0.8);
}

const STAND_IN: Record<MessageKind, string> = {
  text: "",
  photo: "[photo]",
  video: "[video]",
  voice: "[voice note]",
  sticker: "[sticker]",
  gif: "[GIF]",
  file: "[file]",
  media: "[photo or video]",
  call: "[call]",
  missed: "[missed call]",
  deleted: "[deleted message]",
  place: "[location]",
  contact: "[contact]",
  poll: "[poll]",
};

export function sayMessage(m: Pick<Message, "text" | "kind">): string {
  const text = m.text.length > LONGEST_MESSAGE ? `${m.text.slice(0, LONGEST_MESSAGE)}… [cut]` : m.text;
  return [STAND_IN[m.kind], text].filter(Boolean).join(" ");
}

function line(chat: Chat, i: number, before: Message | undefined, first = 0): string {
  const m = chat.messages[i];
  // The time is left out when little of it has passed. It adds up over ten thousand messages.
  const time = before && m.at - before.at < 3 * 60_000 ? "" : `${clock(m.at)} `;
  return `#${first + i + 1} ${time}${chat.people[m.who].name}: ${sayMessage(m).replace(/\n+/g, " / ")}\n`;
}

const WEIGHTY =
  /\b(sorry|love|miss|hate|promise|honest|never|always|why|birthday|engaged|married|pregnant|moved?|broke|breakup|cry|crying|proud|thank|wedding|funeral|hospital|job|leave|leaving|truth|lied?|trust|need to talk)\b|[?!]{2,}|[😭💔❤️😡🥹]/iu;

function weigh(messages: Message[], from: number, to: number): number {
  let score = Math.log2(to - from + 1);
  for (let i = from; i < to; i++) {
    const m = messages[i];
    if (WEIGHTY.test(m.text)) score += 1;
    if (m.text.length > 280) score += 1.2;
    if (m.kind === "missed" || m.kind === "deleted") score += 0.7;
    if (new Date(m.at).getUTCHours() < 5) score += 0.15;
  }
  if (from > 0) score += Math.min(6, Math.log2(1 + (messages[from].at - messages[from - 1].at) / 86_400_000) * 2);
  return score / Math.sqrt(to - from + 4);
}

/**
 * Fits a chat into a token budget. Short chats go in whole. For long ones: how it began,
 * everything recent, and the liveliest conversations from each month in between.
 * `first` is where its numbering starts, for a chat that is read after others.
 */
export function transcribe(chat: Chat, budget: number, first = 0): Transcript {
  const { messages } = chat;
  const pieces: { from: number; to: number; cost: number }[] = [];
  for (const [start, end] of conversationsIn(messages)) {
    for (let from = start; from < end; from += PIECE) {
      const to = Math.min(end, from + PIECE);
      let text = "";
      for (let i = from; i < to; i++) text += line(chat, i, i > from ? messages[i - 1] : undefined);
      pieces.push({ from, to, cost: roughTokens(text) + 14 });
    }
  }
  const total = pieces.reduce((n, p) => n + p.cost, 0);
  const keep = new Set<number>();
  let left = budget;
  const take = (i: number) => {
    if (keep.has(i) || pieces[i].cost > left) return false;
    keep.add(i);
    left -= pieces[i].cost;
    return true;
  };

  if (total <= budget) pieces.forEach((_, i) => keep.add(i));
  else {
    for (let i = 0; i < pieces.length && left > budget * 0.94; i++) if (!take(i)) break;
    for (let i = pieces.length - 1; i >= 0 && left > budget * 0.44; i--) if (!take(i)) break;

    const months = new Map<string, number[]>();
    pieces.forEach((p, i) => {
      if (keep.has(i)) return;
      const month = new Date(messages[p.from].at).toISOString().slice(0, 7);
      months.set(month, [...(months.get(month) ?? []), i]);
    });
    const queues = [...months.values()].map((list) =>
      list.map((i) => ({ i, score: weigh(messages, pieces[i].from, pieces[i].to) })).sort((a, b) => b.score - a.score),
    );
    while (queues.some((q) => q.length)) {
      let took = false;
      for (const q of queues) {
        const next = q.shift();
        if (next && take(next.i)) took = true;
      }
      if (!took && left < budget * 0.02) break;
    }
  }

  let text = "";
  let shown = 0;
  let last = -1; // the message before this piece, if it was shown
  let unbrokenFrom = 0;
  pieces.forEach((p, i) => {
    if (!keep.has(i)) return;
    if (p.from > last + 1) {
      const gap = p.from - last - 1;
      text += `[${thousands(gap)} messages not shown, ${shortDate(messages[last + 1].at)} to ${shortDate(messages[p.from - 1].at)}]\n`;
      unbrokenFrom = p.from;
    }
    for (let k = p.from; k < p.to; k++) {
      const before = k > p.from || last === p.from - 1 ? messages[k - 1] : undefined;
      if (!before || dayOf(before.at) !== dayOf(messages[k].at)) text += `== ${longDate(messages[k].at)}\n`;
      text += line(chat, k, before, first);
      shown++;
    }
    last = p.to - 1;
  });
  return { text, shown, skipped: messages.length - shown, unbrokenFrom };
}

/** Fits several chats into one budget. What the short ones leave over goes to the long ones. */
export function transcribeAll(parts: Pick<Part, "chat" | "from">[], budget: number): Transcript[] {
  const out: Transcript[] = [];
  const size = ({ chat }: Pick<Part, "chat">) => chat.messages.reduce((n, m) => n + m.text.length + 20, 0);
  let left = budget;
  [...parts.keys()]
    .sort((a, b) => size(parts[a]) - size(parts[b]))
    .forEach((i, done) => {
      out[i] = transcribe(parts[i].chat, left / (parts.length - done), parts[i].from);
      left -= roughTokens(out[i].text);
    });
  return out;
}
