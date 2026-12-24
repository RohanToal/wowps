import { isSpecies, type Species } from "./birds";
import type { Material, Part } from "./material";
import type { Stats } from "./stats";
import type { Span } from "./transcript";
import type { MessageKind } from "./types";

/**
 * Reports are written as plain text with a few marks in it, because that streams well and a
 * writer can't get it badly wrong. This file turns that text into something to draw.
 * It runs on half-finished text too, and drops any mark that points at nothing.
 */
export interface ReportDoc {
  title: string;
  dek: string;
  blocks: Block[];
  /** Questions worth a report of their own. */
  next: string[];
  people: { id: number; name: string; bird?: Species }[];
  me: number;
  /** Names of the chats, when the report was written from more than one. */
  chats?: string[];
  /** How the messages were read. Missing from counted reports, and from old ones that skipped messages without saying so. */
  read?: Read;
}

export interface Read {
  /** 1 when everything was read in one go. */
  parts: number;
  /** What Claude would not read, with the times of the first and the last message. */
  missed: { count: number; from: number; to: number }[];
}

export interface QuotedMessage {
  who: number;
  at: number;
  text: string;
  kind: MessageKind;
}

export type Block =
  | { type: "heading"; text: string }
  | { type: "text"; text: string }
  | { type: "list"; items: string[] }
  | { type: "exhibit"; messages: QuotedMessage[]; caption: string; chat?: number }
  | { type: "stat"; value: string; label: string }
  /** About a person, or about the reader in one of several chats. */
  | { type: "card"; who?: number; chat?: number; bird: Species; title: string; text: string }
  /** Something the reader could send. Nobody has sent it. */
  | { type: "draft"; text: string }
  | { type: "verdict"; text: string }
  | { type: "chart"; chart: Chart };

export type Chart =
  | { kind: "balance"; rows: { who: number; value: number }[]; total: number }
  | { kind: "starters"; rows: { who: number; value: number; thirds: number[] | null }[]; total: number }
  | { kind: "timeline"; unit: "week" | "month"; buckets: { start: number; count: number }[] }
  | { kind: "clock"; hours: number[] }
  | { kind: "replies"; rows: { who: number; usual: number; thirds: (number | null)[] | null }[] }
  | { kind: "chats"; measure: Comparison; rows: { name: string; value: number; people: number }[] };

/** Ways to set the reader's chats side by side. */
export type Comparison = "sizes" | "share" | "first" | "waits";

export const CHARTS: Record<Exclude<Chart["kind"], "chats">, string> = {
  balance: "how the messages split between people",
  starters: "who starts the conversations, at the beginning, in the middle and lately",
  timeline: "messages over the whole chat",
  clock: "what time of day people write",
  replies: "how long each person takes to answer when the other one starts (only for chats between two people)",
};

export const COMPARISONS: Record<Comparison, string> = {
  sizes: "how many messages each chat has",
  share: "how much of each chat the reader wrote",
  first: "how often the reader starts the conversation in each chat",
  waits: "how long the reader takes to answer in each chat (only for chats between two people)",
};

const MOST_QUOTED = 12;
const LONGEST_QUOTED = 900;

/** Splits a text at *this* and **this**, which end up at the odd places. */
export const STRESSED = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;

/** Straight quotes to printed ones. For what a writer wrote: messages are quoted exactly as they were sent. */
export const curly = (text: string): string =>
  text
    .replace(/(^|[\s([{—–])(\*{0,2})"(?=\S)/g, "$1$2“")
    .replace(/"/g, "”")
    .replace(/'(?=(?:\d\ds?|til|cause|em|n|tis|twas)\b)/gi, "’")
    .replace(/(^|[\s([{—–“])(\*{0,2})'(?=\S)/g, "$1$2‘")
    .replace(/'/g, "’");

export function chartFrom(kind: string, stats: Stats): Chart | null {
  const present = stats.people.filter((p) => p.messages > 0);
  switch (kind) {
    case "balance":
      return {
        kind,
        total: stats.total,
        rows: present.map((p) => ({ who: p.who, value: p.messages })).sort((a, b) => b.value - a.value),
      };
    case "starters": {
      const rows = present
        .map((p) => ({ who: p.who, value: p.started, thirds: stats.thirds?.map((t) => t.started[p.who]) ?? null }))
        .sort((a, b) => b.value - a.value);
      const total = rows.reduce((n, r) => n + r.value, 0);
      return total >= 5 ? { kind, rows, total } : null;
    }
    case "timeline": {
      const buckets = stats.timeline.buckets.map((b) => ({ start: b.start, count: b.counts.reduce((x, y) => x + y, 0) }));
      return buckets.length >= 3 ? { kind, unit: stats.timeline.unit, buckets } : null;
    }
    case "clock":
      return { kind, hours: Array.from({ length: 24 }, (_, h) => present.reduce((n, p) => n + p.hours[h], 0)) };
    case "replies": {
      const rows = present
        .filter((p) => p.replyMinutes !== null)
        .map((p) => ({
          who: p.who,
          usual: p.replyMinutes!,
          thirds: stats.thirds?.map((t) => t.replyMinutes[p.who]) ?? null,
        }));
      return rows.length === 2 ? { kind, rows } : null;
    }
    default:
      return null;
  }
}

const isComparison = (kind: string): kind is Comparison => Object.hasOwn(COMPARISONS, kind);

function comparison(kind: string, parts: Part[]): Chart | null {
  if (!isComparison(kind)) return null;
  const rows = parts.flatMap(({ name, chat, stats }) => {
    const me = stats.people[chat.me];
    const value = {
      sizes: stats.total,
      share: me.share,
      first: stats.conversations >= 5 ? me.started / stats.conversations : null,
      waits: me.replyMinutes,
    }[kind];
    return value === null ? [] : [{ name, value, people: chat.people.length }];
  });
  return rows.length >= 2 ? { kind: "chats", measure: kind, rows } : null;
}

const SAME: Record<string, string> = { "“": '"', "”": '"', "„": '"', "‘": "'", "’": "'", "`": "'", "–": "-", "—": "-" };

/** What has to be equal for two texts to say the same, and where each letter of it stands. Writers see line breaks as slashes. */
function bare(text: string): { letters: string; at: number[] } {
  let letters = "";
  const at: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (/[\s/]/.test(text[i])) continue;
    const small = text[i].toLowerCase();
    letters += SAME[text[i]] ?? (small.length === 1 ? small : text[i]);
    at.push(i);
  }
  return { letters, at };
}

const LETTER = /[\p{L}\p{N}]/u;

/**
 * The piece of a message that a writer picked out, exactly as it was sent, with dots where something was
 * left out. Null when the message doesn't say that.
 */
export function pieceOf(text: string, words: string): string | null {
  const { letters, at } = bare(text);
  const inWord = (i: number) => i > 0 && LETTER.test(text[i - 1]) && LETTER.test(text[i] ?? "");
  const find = (piece: string, after: number): Span | null => {
    const wanted = bare(piece).letters;
    // A full stop at the end is easily added to a message that has none.
    for (const w of new Set([wanted, wanted.replace(/[.,;:!?]+$/, "")])) {
      let spare: Span | null = null;
      for (let i = w ? letters.indexOf(w, after) : -1; i >= 0; i = letters.indexOf(w, i + 1)) {
        // Not in the middle of a word if there is a better place. Some languages have no spaces to go by.
        if (!inWord(at[i]) && !inWord(at[i + w.length - 1] + 1)) return [i, i + w.length];
        spare ??= [i, i + w.length];
      }
      if (spare) return spare;
    }
    return null;
  };
  // Dots may be the writer's, for what they skipped, or they may be in the message.
  for (const pieces of [[words], words.split(/…|\.{3,}/).filter((p) => p.trim())]) {
    const found: Span[] = [];
    for (const piece of pieces) {
      const next = find(piece, found[found.length - 1]?.[1] ?? 0);
      if (next) found.push(next);
      else break;
    }
    if (!found.length || found.length < pieces.length) continue;
    let end = 0;
    const said = found.map(([from, to]) => {
      end = at[to - 1] + 1;
      while (/[.!?…]/.test(text[end] ?? "")) end++;
      return text.slice(at[from], end);
    });
    const after = text.slice(end).trim() ? (/[.!?…]/.test(text[end - 1]) ? " …" : "…") : "";
    return `${found[0][0] > 0 ? "…" : ""}${said.join(" … ")}${after}`;
  }
  return null;
}

/** "1042-1049, 1051" to message positions. */
function quotedIds(spec: string, total: number): number[] {
  const ids: number[] = [];
  for (const part of spec.split(",")) {
    const m = /^\s*#?(\d+)\s*(?:[-–—]\s*#?(\d+))?\s*$/.exec(part);
    if (!m) return [];
    const from = Number(m[1]);
    const to = Math.min(Number(m[2] ?? m[1]), from + MOST_QUOTED - 1);
    for (let id = from; id <= to; id++) if (id >= 1 && id <= total) ids.push(id - 1);
  }
  return [...new Set(ids)].sort((a, b) => a - b).slice(0, MOST_QUOTED);
}

/** Digits only, so 12,345 and 12.345 and 12 345 are the same number. */
const numbersIn = (text: string) =>
  (text.match(/\d+(?:[.,\u00a0\u202f' ]\d+)*/g) ?? []).map((n) => n.replace(/\D/g, ""));

export function assemble(raw: string, { chat, parts, facts }: Material, finished = true): ReportDoc {
  const several = parts.length > 1;
  const doc: ReportDoc = {
    title: "",
    dek: "",
    blocks: [],
    next: [],
    people: chat.people.map(({ id, name }) => ({ id, name })),
    me: chat.me,
    ...(several && { chats: parts.map((p) => p.name) }),
  };
  const known = new Set(numbersIn(facts.join("\n")));
  const nameOf = new Map(chat.people.map((p) => [p.name.toLowerCase(), p.id]));
  const lines = raw.replace(/\r/g, "").split("\n");
  if (!finished) {
    // The last line is still being written. Hold it back until it can't turn out to be a mark.
    const last = lines[lines.length - 1];
    if (last.trim().length < 8 || /^\s*(\[|#|\**(NEXT|TITLE|DEK))/.test(last)) lines.pop();
    else {
      const runs = last.replace(/\*+$|\[\[?.*$/, "").split(STRESSED);
      // Stars that haven't been closed yet can only be in what comes after the last pair.
      lines[lines.length - 1] = [...runs.slice(0, -1), runs[runs.length - 1].replace(/(?<=\S.*)\*+|^\*+(?=\S)/g, "")].join("");
    }
  }

  let paragraph: string[] = [];
  const flush = () => {
    const text = paragraph.join(" ").trim();
    paragraph = [];
    if (text) doc.blocks.push({ type: "text", text: curly(text) });
  };

  for (const full of lines) {
    const line = full.trim();
    if (!line) {
      flush();
      continue;
    }
    const field = /^\**(TITLE|DEK|NEXT)\**\s*:\**\s*(.+)$/.exec(line);
    if (field) {
      flush();
      const value = curly(field[2].replace(/^\*+|\*+$/g, "").trim());
      if (field[1] === "TITLE") doc.title ||= value;
      else if (field[1] === "DEK") doc.dek ||= value;
      else if (doc.next.length < 4) doc.next.push(value);
      continue;
    }
    const heading = /^#{1,4}\s+(.+)$/.exec(line);
    if (heading) {
      flush();
      doc.blocks.push({ type: "heading", text: curly(heading[1].replace(/\*+/g, "").trim()) });
      continue;
    }
    const mark = /^\[\[(.+)\]\]$/.exec(line);
    if (mark) {
      flush();
      const block = readMark(mark[1].split("|").map((s) => s.trim()));
      if (block) doc.blocks.push(block);
      continue;
    }
    const bullet = /^[-*•]\s+(.+)$/.exec(line);
    if (bullet) {
      flush();
      const last = doc.blocks[doc.blocks.length - 1];
      const item = curly(bullet[1]);
      if (last?.type === "list") last.items.push(item);
      else doc.blocks.push({ type: "list", items: [item] });
      continue;
    }
    if (/^([-*_]\s*){3,}$/.test(line)) continue; // a horizontal rule
    paragraph.push(line.replace(/\[\[[^\]]*\]\]/g, "").replace(/ {2,}/g, " "));
  }
  flush();
  return doc;

  function readMark(fields: string[]): Block | null {
    const [kind, a = "", b = "", c = "", ...rest] = fields;
    switch (kind.toLowerCase()) {
      case "stat":
        return a && b && numbersIn(a).length > 0 && numbersIn(a).every((n) => known.has(n))
          ? { type: "stat", value: a, label: curly(b) }
          : null;
      case "chart": {
        const chart = several ? comparison(a.toLowerCase(), parts) : chartFrom(a.toLowerCase(), parts[0].stats);
        return chart && { type: "chart", chart };
      }
      case "card": {
        const bird = b.toLowerCase();
        if (!isSpecies(bird) || !c) return null;
        const about = { bird, title: curly(c), text: curly(rest.join(" ")) };
        const place = several ? parts.findIndex((p) => p.name.toLowerCase() === a.toLowerCase()) : -1;
        if (place >= 0) return { type: "card", chat: place, ...about };
        const who = nameOf.get(a.toLowerCase());
        if (who === undefined) return null;
        doc.people[who].bird ??= bird;
        return { type: "card", who, ...about };
      }
      case "draft":
        return a ? { type: "draft", text: [a, b, c, ...rest].filter(Boolean).join(" | ") } : null;
      case "verdict":
        return a ? { type: "verdict", text: curly([a, b, c, ...rest].filter(Boolean).join(" ")) } : null;
      default: {
        // [[1042 "some of the words"]] shows only those. Words nobody sent are never shown.
        const [, numbers = "", words] = /^([\d\s#,–—-]+)(?:["“”'‘’„](.*?)["“”'’]?)?$/.exec(kind) ?? [];
        let ids = quotedIds(numbers, chat.messages.length);
        if (!ids.length) return null;
        const place = parts.findLastIndex((p) => ids[0] >= p.from);
        // Message numbers run on from one chat to the next. A quotation doesn't.
        if (several) ids = ids.filter((id) => id < (parts[place + 1]?.from ?? Infinity));
        return {
          type: "exhibit",
          ...(several && { chat: place }),
          messages: ids.map((i) => {
            const { who, at, text: whole, kind: type } = chat.messages[i];
            const text = (words && ids.length === 1 && pieceOf(whole, words)) || whole;
            return { who, at, text: text.length > LONGEST_QUOTED ? `${text.slice(0, LONGEST_QUOTED)}…` : text, kind: type };
          }),
          caption: curly(fields.slice(1).join(" ")),
        };
      }
    }
  }
}

/** The report as plain text, for copying. */
export function asText(doc: ReportDoc, footer: string): string {
  const name = (id: number) => doc.people[id]?.name ?? "";
  const plain = (text: string) => text.replace(/\*/g, "");
  const out = [doc.title, doc.dek, ""];
  for (const b of doc.blocks) {
    if (b.type === "heading") out.push("", b.text.toUpperCase(), "");
    if (b.type === "text" || b.type === "verdict") out.push(plain(b.text), "");
    if (b.type === "list") out.push(...b.items.map((i) => `• ${plain(i)}`), "");
    if (b.type === "draft") out.push(`  Not sent yet: ${b.text}`, "");
    if (b.type === "exhibit") {
      if (b.chat !== undefined) out.push(`  From ${doc.chats?.[b.chat]}`);
      out.push(...b.messages.map((m) => `  ${name(m.who)}: ${m.text || `(${m.kind})`}`));
      out.push(b.caption && `  (${b.caption})`, "");
    }
    if (b.type === "stat") out.push(`${b.value}: ${b.label}`, "");
    if (b.type === "card") out.push(`${b.chat === undefined ? name(b.who!) : doc.chats?.[b.chat]}, ${b.title}. ${plain(b.text)}`, "");
  }
  return `${out.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n\n${footer}`;
}
