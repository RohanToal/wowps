import type { Chat, ChatKind, Message, MessageKind, ParsedChat, RawMessage, Source } from "./types";

/** Chats travel as arrays without field names. It halves the size of a long one. */
type Packed<Who> = [at: number, who: Who, text: string, kind?: MessageKind];

const KINDS: ChatKind[] = ["love", "group", "friend", "family", "work", "other"];
const SOURCES: Source[] = ["whatsapp", "imessage", "instagram", "messenger", "telegram", "line", "kakaotalk"];
const MESSAGE_KINDS = new Set<string>([
  "text", "photo", "video", "voice", "sticker", "gif", "file", "media",
  "call", "missed", "deleted", "place", "contact", "poll",
] satisfies MessageKind[]);

/** Past this, only the most recent messages are kept. */
export const MOST_MESSAGES = 300_000;
const LONGEST_TEXT = 66_000;
const YEAR_2000 = Date.UTC(2000, 0, 1);
const YEAR_2100 = Date.UTC(2100, 0, 1);

export function pack(chat: Chat) {
  return {
    v: 1,
    kind: chat.kind,
    source: chat.source,
    title: chat.title,
    me: chat.me,
    people: chat.people.map((p) => [p.name, ...p.aliases.filter((a) => a !== p.name)]),
    messages: chat.messages
      .slice(-MOST_MESSAGES)
      .map((m): Packed<number> => (m.kind === "text" ? [m.at, m.who, m.text] : [m.at, m.who, m.text, m.kind])),
  };
}

export function packNewer(chat: ParsedChat, since: number) {
  return {
    v: 1,
    source: chat.source,
    me: chat.me,
    messages: chat.messages
      .filter((m) => m.at >= since)
      .slice(-MOST_MESSAGES)
      .map((m): Packed<string> => (m.kind === "text" ? [m.at, m.from, m.text] : [m.at, m.from, m.text, m.kind])),
  };
}

class BadChat extends Error {}

function must(ok: unknown): asserts ok {
  if (!ok) throw new BadChat("That chat arrived damaged.");
}

const isName = (s: unknown): s is string => typeof s === "string" && s.length > 0 && s.length <= 200;

/** Checks everything. This is what a stranger's browser sent. */
export function unpack(input: unknown): Chat {
  must(input && typeof input === "object");
  const p = input as Record<string, unknown>;
  must(p.v === 1 && KINDS.includes(p.kind as ChatKind) && SOURCES.includes(p.source as Source));
  must(typeof p.title === "string" && p.title.length <= 300);
  must(Array.isArray(p.people) && p.people.length >= 2 && p.people.length <= 2000);
  const people = p.people.map((names, id) => {
    must(Array.isArray(names) && names.length > 0 && names.length <= 50 && names.every(isName));
    return { id, name: names[0] as string, aliases: names as string[] };
  });
  must(Number.isInteger(p.me) && (p.me as number) >= 0 && (p.me as number) < people.length);
  const messages = readMessages(p.messages, (who): who is number => Number.isInteger(who) && (who as number) >= 0 && (who as number) < people.length);
  return {
    kind: p.kind as ChatKind,
    source: p.source as Source,
    title: p.title,
    people,
    me: p.me as number,
    messages: messages.map(([at, who, text, kind]): Message => ({ at, who, text, kind: kind ?? "text" })),
  };
}

export function unpackNewer(input: unknown): ParsedChat {
  must(input && typeof input === "object");
  const p = input as Record<string, unknown>;
  must(p.v === 1 && SOURCES.includes(p.source as Source));
  must(p.me === undefined || isName(p.me));
  const messages = readMessages(p.messages, isName);
  return {
    source: p.source as Source,
    title: null,
    me: p.me as string | undefined,
    messages: messages.map(([at, from, text, kind]): RawMessage => ({ at, from, text, kind: kind ?? "text" })),
  };
}

function readMessages<Who>(list: unknown, isWho: (who: unknown) => who is Who): Packed<Who>[] {
  must(Array.isArray(list) && list.length > 0 && list.length <= MOST_MESSAGES);
  let last = 0;
  let sorted = true;
  for (const m of list) {
    must(Array.isArray(m) && m.length >= 3 && m.length <= 4);
    const [at, who, text, kind] = m as unknown[];
    must(Number.isFinite(at) && (at as number) > YEAR_2000 && (at as number) < YEAR_2100);
    must(isWho(who) && typeof text === "string" && text.length <= LONGEST_TEXT);
    must(kind === undefined || MESSAGE_KINDS.has(kind as string));
    if ((at as number) < last) sorted = false;
    last = at as number;
  }
  const messages = list as Packed<Who>[];
  return sorted ? messages : [...messages].sort((a, b) => a[0] - b[0]);
}
