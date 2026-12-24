import { MOST_FILES } from "./files";
import type { Chat, ChatKind, Cut, Hole, Message, MessageKind, Notice, ParsedChat, RawMessage, Source } from "./types";

/** Chats travel as arrays without field names. It halves the size of a long one. */
type Packed<Who> = [at: number, who: Who, text: string, kind?: MessageKind, notices?: Notice[]];

const KINDS: ChatKind[] = ["love", "group", "friend", "family", "work", "other"];
const SOURCES: Source[] = ["whatsapp", "imessage", "instagram", "messenger", "telegram", "line", "kakaotalk"];
const MESSAGE_KINDS = new Set<string>([
  "text", "photo", "video", "voice", "sticker", "gif", "file", "media",
  "call", "missed", "deleted", "place", "contact", "poll", "empty",
] satisfies MessageKind[]);

/** More than this is refused when the file is opened, and here. Nothing is ever left out quietly. */
export const MOST_MESSAGES = 1_000_000;
const LONGEST_TEXT = 66_000;
const YEAR_2000 = Date.UTC(2000, 0, 1);
const YEAR_2100 = Date.UTC(2100, 0, 1);

const packed = <Who>(who: Who, { at, text, kind, notices }: Omit<Message, "who">): Packed<Who> =>
  notices ? [at, who, text, kind, notices] : kind === "text" ? [at, who, text] : [at, who, text, kind];

const unpacked = ([at, , text, kind = "text", notices]: Packed<unknown>): Omit<Message, "who"> => ({ at, text, kind, ...(notices && { notices }) });

export function pack(chat: Chat) {
  return {
    v: 1,
    kind: chat.kind,
    source: chat.source,
    title: chat.title,
    me: chat.me,
    people: chat.people.map((p) => [p.name, ...p.aliases.filter((a) => a !== p.name)]),
    messages: chat.messages.map((m) => packed(m.who, m)),
    holes: chat.holes,
    cut: chat.cut,
  };
}

/** Another export of a chat that has been sent before. What is new in it is worked out where the rest of the chat is. */
export function packMore(chat: ParsedChat) {
  return {
    v: 1,
    source: chat.source,
    title: chat.title ?? undefined,
    me: chat.me,
    messages: chat.messages.map((m) => packed(m.from, m)),
    holes: chat.holes,
    cut: chat.cut,
  };
}

class BadChat extends Error {}

function must(ok: unknown): asserts ok {
  if (!ok) throw new BadChat("That chat arrived damaged.");
}

const isName = (s: unknown): s is string => typeof s === "string" && s.length > 0 && s.length <= 200;
const isTime = (at: unknown): at is number => Number.isFinite(at) && (at as number) > YEAR_2000 && (at as number) < YEAR_2100;

const isNotice = (n: unknown): n is Notice => Array.isArray(n) && n.length === 2 && isTime(n[0]) && typeof n[1] === "string" && n[1].length <= 500;

const isCount = (n: unknown, most: number) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= most;

/** What is known to be missing. */
function readGaps({ holes, cut }: Record<string, unknown>): { holes?: Hole[]; cut?: Cut } {
  must(holes === undefined || (Array.isArray(holes) && holes.length <= 100));
  for (const h of (holes as unknown[] | undefined) ?? []) must(Array.isArray(h) && h.length === 2 && h.every(isTime) && h[0] < h[1]);
  if (cut !== undefined) {
    must(cut && typeof cut === "object");
    const { why, most, here, full } = cut as Record<string, unknown>;
    if (why === "most") must(isCount(most, MOST_MESSAGES));
    else if (why === "part") {
      must(typeof full === "boolean" && Array.isArray(here) && here.length > 0 && here.length <= MOST_FILES);
      for (const f of here) must(Array.isArray(f) && f.length === 3 && isCount(f[0], MOST_FILES) && isTime(f[1]) && isTime(f[2]) && f[1] <= f[2]);
    } else must(why === "year");
  }
  return { ...(holes !== undefined && { holes: holes as Hole[] }), ...(cut !== undefined && { cut: cut as Cut }) };
}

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
    messages: messages.map((m): Message => ({ ...unpacked(m), who: m[1] })),
    ...readGaps(p),
  };
}

export function unpackMore(input: unknown): ParsedChat {
  must(input && typeof input === "object");
  const p = input as Record<string, unknown>;
  must(p.v === 1 && SOURCES.includes(p.source as Source));
  must(p.me === undefined || isName(p.me));
  must(p.title === undefined || (typeof p.title === "string" && p.title.length <= 300));
  const messages = readMessages(p.messages, isName);
  return {
    source: p.source as Source,
    title: (p.title as string | undefined) ?? null,
    me: p.me as string | undefined,
    messages: messages.map((m): RawMessage => ({ ...unpacked(m), from: m[1] })),
    ...readGaps(p),
  };
}

function readMessages<Who>(list: unknown, isWho: (who: unknown) => who is Who): Packed<Who>[] {
  must(Array.isArray(list) && list.length > 0 && list.length <= MOST_MESSAGES);
  let last = 0;
  let sorted = true;
  for (const m of list) {
    must(Array.isArray(m) && m.length >= 3 && m.length <= 5);
    const [at, who, text, kind, notices] = m as unknown[];
    must(isTime(at));
    must(isWho(who) && typeof text === "string" && text.length <= LONGEST_TEXT);
    must(kind === undefined || MESSAGE_KINDS.has(kind as string));
    must(notices === undefined || (Array.isArray(notices) && notices.every(isNotice)));
    if (at < last) sorted = false;
    last = at;
  }
  const messages = list as Packed<Who>[];
  return sorted ? messages : [...messages].sort((a, b) => a[0] - b[0]);
}
