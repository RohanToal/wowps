import { isSpecies, type Species } from "./birds";
import type { Stats } from "./stats";
import type { Chat, MessageKind } from "./types";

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
  | { type: "exhibit"; messages: QuotedMessage[]; caption: string }
  | { type: "stat"; value: string; label: string }
  | { type: "card"; who: number; bird: Species; title: string; text: string }
  | { type: "verdict"; text: string }
  | { type: "chart"; chart: Chart };

export type Chart =
  | { kind: "balance"; rows: { who: number; value: number }[]; total: number }
  | { kind: "starters"; rows: { who: number; value: number; thirds: number[] | null }[]; total: number }
  | { kind: "timeline"; unit: "week" | "month"; buckets: { start: number; count: number }[] }
  | { kind: "clock"; hours: number[] }
  | { kind: "replies"; rows: { who: number; usual: number; thirds: (number | null)[] | null }[] };

export const CHARTS: Record<Chart["kind"], string> = {
  balance: "how the messages split between people",
  starters: "who starts the conversations, at the beginning, in the middle and lately",
  timeline: "messages over the whole chat",
  clock: "what time of day people write",
  replies: "how long each person takes to answer when the other one starts (only for chats between two people)",
};

const MOST_QUOTED = 12;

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

export interface Source {
  chat: Chat;
  stats: Stats;
  facts: string[];
}

export function assemble(raw: string, { chat, stats, facts }: Source, finished = true): ReportDoc {
  const doc: ReportDoc = {
    title: "",
    dek: "",
    blocks: [],
    next: [],
    people: chat.people.map(({ id, name }) => ({ id, name })),
    me: chat.me,
  };
  const known = new Set(numbersIn(facts.join("\n")));
  const nameOf = new Map(chat.people.map((p) => [p.name.toLowerCase(), p.id]));
  const lines = raw.replace(/\r/g, "").split("\n");
  if (!finished) {
    // The last line is still being written. Hold it back until it can't turn out to be a mark.
    const last = lines[lines.length - 1];
    if (last.trim().length < 8 || /^\s*(\[|#|\**(NEXT|TITLE|DEK))/.test(last)) lines.pop();
    else lines[lines.length - 1] = last.replace(/\*+$|\[\[?.*$/, "");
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

  function readMark(parts: string[]): Block | null {
    const [kind, a = "", b = "", c = "", ...rest] = parts;
    switch (kind.toLowerCase()) {
      case "stat":
        return a && b && numbersIn(a).length > 0 && numbersIn(a).every((n) => known.has(n))
          ? { type: "stat", value: a, label: curly(b) }
          : null;
      case "chart": {
        const chart = chartFrom(a.toLowerCase(), stats);
        return chart && { type: "chart", chart };
      }
      case "card": {
        const who = nameOf.get(a.toLowerCase());
        const bird = b.toLowerCase();
        if (who === undefined || !isSpecies(bird) || !c) return null;
        doc.people[who].bird ??= bird;
        return { type: "card", who, bird, title: curly(c), text: curly(rest.join(" ")) };
      }
      case "verdict":
        return a ? { type: "verdict", text: curly([a, b, c, ...rest].filter(Boolean).join(" ")) } : null;
      default: {
        const ids = quotedIds(kind, chat.messages.length);
        if (!ids.length) return null;
        return {
          type: "exhibit",
          messages: ids.map((i) => {
            const { who, at, text, kind: type } = chat.messages[i];
            return { who, at, text: text.length > 900 ? `${text.slice(0, 900)}…` : text, kind: type };
          }),
          caption: curly(parts.slice(1).join(" ")),
        };
      }
    }
  }
}

/** The report as plain text, for copying. */
export function asText(doc: ReportDoc, footer: string): string {
  const name = (id: number) => doc.people[id]?.name ?? "";
  const out = [doc.title, doc.dek, ""];
  for (const b of doc.blocks) {
    if (b.type === "heading") out.push("", b.text.toUpperCase(), "");
    if (b.type === "text" || b.type === "verdict") out.push(b.text.replace(/\*/g, ""), "");
    if (b.type === "list") out.push(...b.items.map((i) => `• ${i}`), "");
    if (b.type === "exhibit") {
      out.push(...b.messages.map((m) => `  ${name(m.who)}: ${m.text || `(${m.kind})`}`));
      out.push(b.caption && `  (${b.caption})`, "");
    }
    if (b.type === "stat") out.push(`${b.value}: ${b.label}`, "");
    if (b.type === "card") out.push(`${name(b.who)}, ${b.title}. ${b.text}`, "");
  }
  return `${out.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n\n${footer}`;
}
