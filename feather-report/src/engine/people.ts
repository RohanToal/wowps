import type { Chat, ChatKind, ParsedChat, Person } from "./types";

/** One row on the "who's who" screen: a person, and the names they go by in the export. */
export interface Draft {
  name: string;
  aliases: string[];
  messages: number;
}

/** Everyone who said something, most talkative first. */
export function listPeople(chat: ParsedChat): Draft[] {
  const counts = new Map<string, number>();
  for (const m of chat.messages) counts.set(m.from, (counts.get(m.from) ?? 0) + 1);
  return [...counts]
    .map(([name, messages]) => ({ name, aliases: [name], messages }))
    .sort((a, b) => b.messages - a.messages);
}

export function mergePeople(people: Draft[], keep: Draft, other: Draft): Draft[] {
  return people
    .filter((p) => p !== other)
    .map((p) =>
      p === keep
        ? { ...p, aliases: [...p.aliases, ...other.aliases], messages: p.messages + other.messages }
        : p,
    );
}

/** Takes a merged person apart again. */
export function splitPerson(people: Draft[], person: Draft, chat: ParsedChat): Draft[] {
  const originals = listPeople(chat).filter((p) => person.aliases.includes(p.name));
  return [...people.filter((p) => p !== person), ...originals].sort((a, b) => b.messages - a.messages);
}

/** People who aren't in your contacts go by their phone number. */
export const isNumber = (name: string) => /^\+?[\d\s().-]{6,}$/.test(name);
const words = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean);

/** Pairs that look like one person: "Sam" and "Sam Okafor", or a number that never overlaps with a name. */
export function likelySame(people: Draft[], chat: ParsedChat): [Draft, Draft][] {
  const spans = new Map<string, [number, number]>();
  for (const m of chat.messages) {
    const span = spans.get(m.from);
    if (span) span[1] = m.at;
    else spans.set(m.from, [m.at, m.at]);
  }
  const span = (p: Draft): [number, number] => {
    const all = p.aliases.map((a) => spans.get(a)!).filter(Boolean);
    return [Math.min(...all.map((s) => s[0])), Math.max(...all.map((s) => s[1]))];
  };

  const pairs: [Draft, Draft][] = [];
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const [a, b] = [people[i], people[j]];
      const [wa, wb] = [words(a.name), words(b.name)];
      const [short, long] = wa.length <= wb.length ? [wa, wb] : [wb, wa];
      const sameName =
        short.length > 0 && !isNumber(a.name) && !isNumber(b.name) && short.every((w, k) => long[k] === w);
      // Someone who changed phone: one name stops for good before the other starts.
      const [sa, sb] = [span(a), span(b)];
      const handover = isNumber(a.name) !== isNumber(b.name) && people.length > 2 && (sa[1] < sb[0] || sb[1] < sa[0]);
      if (sameName || handover) pairs.push([a, b]);
    }
  }
  return pairs;
}

export function buildChat(
  parsed: ParsedChat,
  drafts: Draft[],
  me: Draft,
  kind: ChatKind,
  title?: string,
): Chat {
  const people: Person[] = drafts.map((d, id) => ({
    id,
    name: d.name.trim() || d.aliases[0],
    aliases: d.aliases,
  }));
  const who = new Map<string, number>();
  for (const p of people) for (const alias of p.aliases) who.set(alias, p.id);
  return {
    kind,
    source: parsed.source,
    title: title?.trim() || parsed.title || people.map((p) => p.name).slice(0, 4).join(", "),
    people,
    me: drafts.indexOf(me),
    messages: parsed.messages
      .filter((m) => who.has(m.from))
      .map(({ at, from, text, kind: type }) => ({ at, who: who.get(from)!, text, kind: type })),
  };
}

/** Adds newer messages from a fresh export of the same chat, matching people by the names they had. */
export function addNewer(chat: Chat, parsed: ParsedChat): { chat: Chat; added: number; strangers: string[] } {
  const last = chat.messages[chat.messages.length - 1]?.at ?? 0;
  const who = new Map<string, number>();
  for (const p of chat.people) for (const alias of [...p.aliases, p.name]) who.set(alias, p.id);
  if (parsed.me) who.set(parsed.me, chat.me);

  const people = [...chat.people];
  const strangers: string[] = [];
  const seen = new Set(chat.messages.filter((m) => m.at === last).map((m) => `${m.who}\0${m.text}`));
  const fresh = parsed.messages.filter((m) => m.at >= last);
  const messages = [...chat.messages];
  for (const m of fresh) {
    if (!who.has(m.from)) {
      who.set(m.from, people.length);
      people.push({ id: people.length, name: m.from, aliases: [m.from] });
      strangers.push(m.from);
    }
    const id = who.get(m.from)!;
    if (m.at === last && seen.has(`${id}\0${m.text}`)) continue;
    messages.push({ at: m.at, who: id, text: m.text, kind: m.kind });
  }
  return { chat: { ...chat, people, messages }, added: messages.length - chat.messages.length, strangers };
}
