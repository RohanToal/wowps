import { compared, facts } from "./facts";
import { measure, type Stats } from "./stats";
import type { Span } from "./transcript";
import type { Chat, Message, Person, Source } from "./types";

export const APP_NAMES: Record<Source, string> = {
  whatsapp: "WhatsApp",
  imessage: "iMessage",
  instagram: "Instagram",
  messenger: "Messenger",
  telegram: "Telegram",
  line: "LINE",
  kakaotalk: "KakaoTalk",
};

/** One of the chats a report is written from. Nearly always there is only one. */
export interface Part {
  chat: Chat;
  stats: Stats;
  /** What it's called in the report. */
  name: string;
  /** Position of its first message, when the chats are laid end to end. */
  from: number;
  /** Its counts, in words. */
  facts: string[];
}

/** Which of these messages belong to one of the chats, as positions in that chat. Null when none of them do. */
export function inChat({ chat, from }: Pick<Part, "chat" | "from">, [first, end]: Span): Span | null {
  const own: Span = [Math.max(0, first - from), Math.min(chat.messages.length, end - from)];
  return own[0] < own[1] ? own : null;
}

/** What a report is written from. */
export interface Material {
  /** The chat, or all of them laid end to end, with the reader as one person. */
  chat: Chat;
  parts: Part[];
  /** The reader in each chat, in figures that can be compared. Empty for a single chat. */
  sideBySide: string[];
  /** Every count there is, in words. A number that isn't in here doesn't get printed. */
  facts: string[];
}

/** Tells equal names apart: with a hint first, and with a number if that isn't enough. */
export function distinct(names: string[], hint: (i: number) => string): string[] {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const hinted = names.map((n, i) => (names.some((m, k) => k !== i && same(m, n)) ? `${n} (${hint(i)})` : n));
  return hinted.map((n, i) => {
    const before = hinted.slice(0, i).filter((m) => same(m, n)).length;
    return before ? `${n} ${before + 1}` : n;
  });
}

export const chatNames = (chats: Pick<Chat, "title" | "source">[]): string[] =>
  distinct(
    chats.map((c) => c.title),
    (i) => APP_NAMES[chats[i].source],
  );

/** Lays several chats end to end, with the reader as one person and everyone else kept apart. */
export function joined(chats: Chat[]): { chat: Chat; parts: Pick<Part, "chat" | "name" | "from">[] } {
  if (chats.length === 1) return { chat: chats[0], parts: [{ chat: chats[0], name: chats[0].title, from: 0 }] };

  const titles = chatNames(chats);
  const reader = chats[0].people[chats[0].me].name;
  // The same name in two chats may be the same person or not. Nobody can tell from here.
  const others = chats.flatMap((chat, i) => chat.people.filter((p) => p.id !== chat.me).map((p) => ({ i, name: p.name })));
  const names = distinct([reader, ...others.map((o) => o.name)], (k) => {
    if (k === 0) return "you";
    const { i, name } = others[k - 1];
    return titles[i].toLowerCase().startsWith(name.toLowerCase()) ? APP_NAMES[chats[i].source] : titles[i];
  });

  const people: Person[] = [{ id: 0, name: reader, aliases: [] }];
  const messages: Message[] = [];
  const parts = chats.map((chat, i) => {
    const ids = chat.people.map((p) => {
      if (p.id === chat.me) return 0;
      people.push({ id: people.length, name: names[people.length], aliases: [] });
      return people.length - 1;
    });
    const from = messages.length;
    for (const m of chat.messages) messages.push({ ...m, who: ids[m.who] });
    const own: Chat = { ...chat, title: titles[i], people: chat.people.map((p) => ({ ...p, name: people[ids[p.id]].name })) };
    return { chat: own, name: titles[i], from };
  });
  return { chat: { kind: "other", source: chats[0].source, title: titles.join(", "), people, me: 0, messages }, parts };
}

export function gather(chats: Chat[]): Material {
  const { chat, parts: laid } = joined(chats);
  const parts = laid.map((p): Part => {
    const stats = measure(p.chat);
    return { ...p, stats, facts: facts(p.chat, stats, p.from) };
  });
  const sideBySide = parts.length > 1 ? compared(parts) : [];
  return { chat, parts, sideBySide, facts: [...parts.flatMap((p) => p.facts), ...sideBySide] };
}
