import type { Read } from "./markup";
import { inChat, type Material, type Part } from "./material";
import { peopleIn, readingPrompt, reportPrompt, type Digest, type Notes, type Order, type Past, type Prompt } from "./prompts";
import { line, transcript, type Span } from "./transcript";

/**
 * Every message of a chat is read for every report. When they all fit in one request, that is all there
 * is to it. When they don't, the chat is divided into parts, someone takes notes on each of them, and the
 * report is written from the notes, the passages marked along the way and the latest messages.
 */

/** Who does the reading, and how much they can take at a time. The server and the preview each have their own. */
export interface Reader {
  /** Measures a text. The limits below are in the same unit. */
  size(text: string): number;
  /** The most that goes into one request with the whole chat in it. */
  whole: number;
  /** The most that goes into one request to take notes. */
  part: number;
  /** The most that goes into the request to write the report, once there are notes. */
  desk: number;
  /** The size of one word of notes, roughly. */
  word: number;
  /** How many parts are read at the same time. */
  atOnce: number;
  /** Takes notes on one part. */
  read(prompt: Prompt): Promise<string>;
  /** True for the error that means Claude would not read something. The other parts are read all the same. */
  declined(error: unknown): boolean;
  /** Saves the notes so far, so that a second try goes on from there. Throws when nobody is waiting for them any more. */
  keep(notes: Notes[], progress: Progress): Promise<void>;
}

export interface Progress {
  /** Messages read so far. */
  read: number;
  /** When the last of them was sent, counting only those with nothing unread before them. */
  until: number;
}

/**
 * Divides the messages of all chats into parts that fit. Every message is in exactly one part. Parts are
 * about the same size, and end where the chat goes quiet so that few conversations are torn in two.
 */
export function divide(parts: Pick<Part, "chat" | "from">[], most: number, size: Reader["size"]): Span[] {
  const sizes: number[] = [];
  const pauses: number[] = []; // how long it was quiet before each message
  for (const { chat, from } of parts) {
    chat.messages.forEach((m, i) => {
      const before = chat.messages[i - 1];
      sizes.push(size(line(chat, i, before, from)));
      pauses.push(before ? m.at - before.at : Infinity);
    });
  }
  const spans: Span[] = [];
  let left = sizes.reduce((sum, n) => sum + n, 0);
  for (let from = 0; from < sizes.length; ) {
    const target = left / Math.ceil(left / most);
    const limit = Math.min(most, target * 1.06);
    let to = from;
    let used = 0;
    let stop = { to: 0, used: 0, pause: -1 };
    while (to < sizes.length && (to === from || used + sizes[to] <= limit)) {
      used += sizes[to++];
      const pause = pauses[to] ?? Infinity;
      if (used >= target * 0.9 && pause >= stop.pause) stop = { to, used, pause };
    }
    if (!stop.to) stop = { to, used, pause: 0 };
    spans.push([from, stop.to]);
    left -= stop.used;
    from = stop.to;
  }
  return spans;
}

const LONGEST_MARK = 12;

/** The passages somebody marked in their notes. Anything that isn't in the part they read is a slip, and is left out. */
export function marksIn({ text, from, to }: Notes): Span[] {
  const found = [...(text ?? "").matchAll(/\[\[\s*#?(\d+)\s*(?:[-–—]\s*#?(\d+)\s*)?(?:["“|][^\]]*)?\]\]/g)];
  return found.flatMap(([, a, b = a]): Span[] => {
    const start = Number(a) - 1;
    const end = Math.min(Number(b), start + LONGEST_MARK, to);
    return start >= from && start < end ? [[start, end]] : [];
  });
}

const OPENING = 40;

/** What the writer sees word for word next to the notes: how each chat began, what was marked, and the latest messages. */
export function choose(parts: Part[], notes: Notes[], room: number, size: Reader["size"]): Span[] {
  const chosen: Span[] = [];
  const cost = ([from, to]: Span) =>
    parts.reduce((sum, p) => {
      const own = inChat(p, [from, to]);
      return own ? sum + size(transcript(p.chat, [own], p.from)) : sum;
    }, 0);
  let left = room;
  const take = (span: Span, most: number): boolean => {
    const c = cost(span);
    if (c > Math.min(left, most)) return false;
    chosen.push(span);
    left -= c;
    return true;
  };

  for (const p of parts) {
    for (let n = Math.min(OPENING, p.chat.messages.length); n > 0; n >>= 1) {
      if (take([p.from, p.from + n], (room * 0.06) / parts.length)) break;
    }
  }
  // The best of each part first, then the second best of each, so no year is left without.
  const marked = notes.map(marksIn);
  for (let k = 0; marked.some((m) => k < m.length); k++) {
    for (const m of marked) if (k < m.length) take(m[k], left - room * 0.4);
  }
  // What the short chats leave over goes to the long ones.
  const byLength = [...parts].sort((a, b) => a.chat.messages.length - b.chat.messages.length);
  byLength.forEach(({ chat, from }, done) => {
    const share = (left * 0.98) / (parts.length - done);
    let first = chat.messages.length;
    let used = 0;
    while (first > 0) {
      used += size(line(chat, first - 1, chat.messages[first - 2], from));
      if (used > share) break;
      first--;
    }
    if (first < chat.messages.length) take([from + first, from + chat.messages.length], left);
  });

  const merged: Span[] = [];
  for (const [from, to] of chosen.sort((a, b) => a[0] - b[0])) {
    const last = merged[merged.length - 1];
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else merged.push([from, to]);
  }
  return merged;
}

/** Two texts with the same print are the same text. */
function print(text: string): string {
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = (Math.imul(b, 33) + c) | 0;
  }
  return `${text.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}

const between = (least: number, n: number, most: number) => Math.max(least, Math.min(most, Math.round(n)));

/** Reads everything there is, and resolves to what the writer needs to write the report. */
export async function readAll(
  material: Material,
  order: Order,
  past: Past,
  reader: Reader,
  kept: Notes[] = [],
): Promise<{ prompt: Prompt; read: Read }> {
  const { parts, chat } = material;
  const size = (prompt: Prompt) => reader.size(prompt.system) + reader.size(prompt.user);
  const whole = reportPrompt(material, order, past);
  if (size(whole) <= reader.whole) return { prompt: whole, read: { parts: 1, missed: [] } };

  const ask = (span: Span, at: { part: number; of: number; words: number; marks: number }) => readingPrompt(material, order, past, span, at);
  const instructions = size(ask([0, 0], { part: 999, of: 999, words: 9999, marks: 99 })) + parts.reduce((n, p) => n + reader.size(peopleIn(p)), 0);
  const spans = divide(parts, reader.part * 0.985 - instructions, reader.size);
  const share = reader.desk / spans.length;
  const words = between(1, (share * 0.36) / reader.word / 10, 140) * 10;
  // A passage is six messages or so. How long those are differs a lot from chat to chat.
  const passage = (6 * (size(whole) - instructions)) / chat.messages.length;
  const marks = between(2, (share * 0.2) / passage, 12);

  const all = spans.map(([from, to], i) => {
    const prompt = () => ask([from, to], { part: i + 1, of: spans.length, words, marks });
    const { system, user } = prompt();
    return { from, to, prompt, key: print(system + user) };
  });
  // Notes are only good for the very same messages. A part that was declined gets another chance.
  const good = new Map(kept.filter((n) => n.text !== null).map((n) => [n.key, n]));
  const done: (Notes | undefined)[] = all.map(({ key }) => good.get(key));
  const queue = all.flatMap((_, i) => (done[i] ? [] : [i]));

  const progress = (): Progress => {
    const gap = done.findIndex((n) => !n);
    const end = gap < 0 ? chat.messages.length : all[gap].from;
    return { read: done.reduce((sum, n) => sum + (n ? n.to - n.from : 0), 0), until: end ? chat.messages[end - 1].at : 0 };
  };
  const keep = () => reader.keep(done.filter((n) => n !== undefined), progress());

  const failures: unknown[] = [];
  const refusals: unknown[] = [];
  const work = async () => {
    while (queue.length && !failures.length) {
      const i = queue.shift()!;
      const { from, to, key, prompt } = all[i];
      try {
        const text = await reader.read(prompt()).catch((error: unknown) => {
          if (!reader.declined(error)) throw error;
          refusals.push(error);
          return null;
        });
        done[i] = { from, to, key, text };
        await keep();
      } catch (error) {
        failures.push(error);
      }
    }
  };
  await keep();
  await Promise.all(Array.from({ length: Math.min(reader.atOnce, queue.length) }, work));
  // What the others finished in the meantime has been saved, so a second try is a shorter one.
  if (failures.length) throw failures[0];
  if (refusals.length === all.length) throw refusals[0];
  const notes = done as Notes[];

  const digest: Digest = { notes: fitted(notes, reader, size(reportPrompt(material, order, past, { notes: [], shown: [] }))), shown: [] };
  const room = reader.desk * 0.99 - size(reportPrompt(material, order, past, digest));
  digest.shown = choose(parts, notes, room, reader.size);
  return {
    prompt: reportPrompt(material, order, past, digest),
    read: {
      parts: notes.length,
      missed: notes.flatMap((n) =>
        n.text === null ? [{ count: n.to - n.from, from: chat.messages[n.from].at, to: chat.messages[n.to - 1].at }] : [],
      ),
    },
  };
}

/** Notes that ran on for much too long are cut back, evenly. They have to fit on the desk with something to quote from. */
function fitted(notes: Notes[], { desk, size }: Reader, rest: number): Notes[] {
  const total = notes.reduce((sum, n) => sum + size(n.text ?? ""), 0);
  const most = (desk - rest) * 0.7;
  if (total <= most) return notes;
  return notes.map((n) => {
    if (n.text === null) return n;
    const short = n.text.slice(0, Math.floor((n.text.length * most) / total));
    return { ...n, text: short.slice(0, Math.max(short.lastIndexOf("\n"), short.lastIndexOf(". ") + 1)) || short };
  });
}
