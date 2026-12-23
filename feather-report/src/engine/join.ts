import type { Hole, ParsedChat, RawMessage } from "./types";

/** Puts exports of one chat together: an older one with a newer one, or one that came in several files. */

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** A text this long is hardly ever sent twice, so it shows which message is which. */
const TELLING = 16;
/** When one export ends this long before the next begins, there may be something missing between them. */
const HOLE = 7 * DAY;

const bump = <K>(counts: Map<K, number>, key: K) => counts.set(key, (counts.get(key) ?? 0) + 1);
const commonest = <K>(counts: Map<K, number>) => [...counts].sort((a, b) => b[1] - a[1])[0] as [K, number] | undefined;
const minute = (at: number) => Math.floor(at / MINUTE);
const first = ({ messages }: ParsedChat) => messages[0].at;
const last = ({ messages }: ParsedChat) => messages[messages.length - 1].at;
const namesIn = ({ messages }: ParsedChat) => new Set(messages.map((m) => m.from));
/** What a chat is called, without the number a second download gets. */
const plain = (title: string | null) => title?.toLowerCase().replace(/[\s_-]*\(?\d{1,2}\)?$/, "").trim();

function inOrder(chat: ParsedChat): ParsedChat {
  const { messages } = chat;
  for (let i = 1; i < messages.length; i++) {
    if (messages[i].at < messages[i - 1].at) return { ...chat, messages: [...messages].sort((a, b) => a.at - b.at) };
  }
  return chat;
}

/** The other export with the names and the times of this one, or null when it's a different chat. */
function translate(chat: ParsedChat, other: ParsedChat): ParsedChat | null {
  if (chat.source !== other.source) return null;
  const [from, to] = [Math.max(first(chat), first(other)), Math.min(last(chat), last(other))];
  const near = (m: RawMessage) => m.text.length >= TELLING && m.at > from - DAY && m.at < to + DAY;

  /** Long texts that were sent only once. */
  const telling = (messages: RawMessage[]) => {
    const once = new Map<string, RawMessage | null>();
    for (const m of messages) if (near(m)) once.set(m.text, once.has(m.text) ? null : m);
    return once;
  };
  const here = telling(chat.messages);
  let tested = 0;
  let found = 0;
  let k = 0; // the last message here that was sent before
  const shifts = new Map<number, number>();
  const votes = new Map<string, Map<string, number>>();
  for (const m of telling(other.messages).values()) {
    const same = m && here.get(m.text);
    if (!m || same === null) continue;
    while (k + 1 < chat.messages.length && chat.messages[k + 1].at <= m.at) k++;
    // Where this one has nothing at all, it proves nothing that the message isn't here.
    const covered = m.at - chat.messages[k].at < DAY || (chat.messages[k + 1]?.at ?? Infinity) - m.at < DAY;
    if (m.at >= from && m.at <= to && covered) tested++;
    if (!same) continue;
    found++;
    bump(shifts, minute(same.at) - minute(m.at));
    if (!votes.has(m.from)) votes.set(m.from, new Map());
    bump(votes.get(m.from)!, same.from);
  }
  // Exports show the time where the phone is, and phones travel. Still, all of them are off by about the same.
  const [shift, agree] = commonest(shifts) ?? [0, 0];
  const steady = agree >= found * 0.4;

  const [ours, theirs] = [namesIn(chat), namesIn(other)];
  const known = [...theirs].filter((n) => ours.has(n)).length;
  const sameTitle = Boolean(chat.title && other.title) && plain(chat.title) === plain(other.title);
  const pair = ours.size === 2 && theirs.size === 2;
  const proven = found >= 5 && found >= tested * 0.3 && steady;
  const refuted = tested >= 20 && found < tested * 0.05;
  const likely = pair ? known === 2 || (known === 1 && sameTitle) : (sameTitle && known > 0) || (known >= 3 && known >= Math.min(ours.size, theirs.size) / 2);
  if (!proven && (refuted || !likely)) return null;

  const travelled = Math.abs(shift) >= 15 && shift % 15 === 0 && agree >= 3 && steady ? shift * MINUTE : 0;

  // Whoever said the same things is the same person, whatever they were called in someone's contacts back then.
  const names = new Map<string, string>();
  for (const name of theirs) {
    const [guess, n] = commonest(votes.get(name) ?? new Map<string, number>()) ?? [name, 0];
    if (ours.has(name)) names.set(name, name);
    else if (n >= 2) names.set(name, guess);
  }
  if (pair && names.size === 1) {
    const [[theirName, ourName]] = names;
    names.set([...theirs].find((n) => n !== theirName)!, [...ours].find((n) => n !== ourName)!);
  }
  const named = (name: string) => names.get(name) ?? name;
  return {
    ...other,
    me: other.me && named(other.me),
    holes: other.holes?.map(([a, b]): Hole => [a + travelled, b + travelled]),
    messages: other.messages.map((m) => ({ ...m, at: m.at + travelled, from: named(m.from) })),
  };
}

/** The same message can look different in another export: with or without its seconds, and "media" for a photo. */
const alike = (a: RawMessage, b: RawMessage) => a.text === b.text && (a.kind === "text") === (b.kind === "text");

/**
 * What the other export has from before this one begins, from after it ends, and from long stretches
 * where this one has nothing. In between, this one is taken at its word: a message that looks
 * different there has been edited or deleted since.
 */
function missing({ messages: here }: ParsedChat, { messages: theirs }: ParsedChat): RawMessage[] {
  const minutes = here.map((m) => minute(m.at));
  // An export can begin or end in the middle of a minute.
  const edges = new Map([minutes[0], minutes[minutes.length - 1]].map((edge) => [edge, here.filter((_, i) => minutes[i] === edge)]));
  const out: RawMessage[] = [];
  let i = 0;
  let k = 0;
  while (k < theirs.length) {
    const now = minute(theirs[k].at);
    while (i < here.length && minutes[i] < now) i++;
    if (minutes[i] === now) {
      const left = edges.get(now);
      const same = left?.findIndex((m) => alike(m, theirs[k]));
      if (same === -1) out.push(theirs[k]);
      else if (same !== undefined) left!.splice(same, 1);
      k++;
      continue;
    }
    let end = k;
    while (end < theirs.length && (i === here.length || minute(theirs[end].at) < minutes[i])) end++;
    const run = theirs.slice(k, end);
    if (i === 0 || i === here.length || run.some((m) => m.at - here[i - 1].at > DAY && here[i].at - m.at > DAY)) for (const m of run) out.push(m);
    k = end;
  }
  return out;
}

/** What is left of these holes once some messages from inside them have turned up. Undefined when that's nothing. */
export function holesLeft(holes: Hole[], messages: RawMessage[], least = HOLE): Hole[] | undefined {
  const left = holes
    .flatMap(([a, b]): Hole[] => {
      const inside = messages.filter((m) => m.at > a && m.at < b);
      return inside.length ? [[a, inside[0].at], [inside[inside.length - 1].at, b]] : [[a, b]];
    })
    .filter(([a, b]) => b - a > least)
    .sort((a, b) => a[0] - b[0]);
  return left.length ? left : undefined;
}

function together(chat: ParsedChat, other: ParsedChat, extra: RawMessage[]): ParsedChat {
  const end = last(chat);
  const messages = [...extra.filter((m) => m.at < end), ...chat.messages, ...extra.filter((m) => m.at >= end)].sort((a, b) => a.at - b.at);
  const between: Hole = first(other) > end ? [end, first(other)] : [last(other), first(chat)];
  const starts = minute(first(other)) - minute(first(chat));
  return {
    ...chat,
    title: chat.title ?? other.title,
    me: chat.me ?? other.me,
    messages,
    holes: holesLeft([...(chat.holes ?? []), ...(other.holes ?? []), between], messages),
    // Only the oldest export can say whether something came before it.
    cut: starts < 0 ? other.cut : starts > 0 ? chat.cut : chat.cut && other.cut,
  };
}

/** Adds what is only in the other export. Null when that one is a different chat. */
export function join(chat: ParsedChat, other: ParsedChat): ParsedChat | null {
  const [a, b] = [inOrder(chat), inOrder(other)];
  const same = translate(a, b);
  return same && together(a, same, missing(a, same));
}

/** Puts two different conversations into one, for somebody who writes from two numbers. */
export function mix(chat: ParsedChat, other: ParsedChat): ParsedChat {
  const [a, b] = [inOrder(chat), inOrder(other)];
  return { ...together(a, b, b.messages), holes: a.holes };
}

/** Sorts a pile of exports into chats, each as complete as they make it. */
export function joinUp(exports: ParsedChat[]): ParsedChat[] {
  const chats: ParsedChat[] = [];
  // The newest first. Every older one then only has to add what came before.
  for (const next of exports.filter((c) => c.messages.length).sort((a, b) => last(b) - last(a))) {
    let i = 0;
    let more: ParsedChat | null = null;
    while (i < chats.length && !(more = join(chats[i], next))) i++;
    chats[i] = more ?? next;
  }
  return chats;
}
