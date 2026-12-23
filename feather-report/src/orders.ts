import { allAsks, askedFor, FEWEST_CHATS, isFollowUp, readAnswers, sayAnswer, sceneOf, unanswered } from "./engine/followups";
import { asText, type ReportDoc } from "./engine/markup";
import { chatNames, joined, type Material } from "./engine/material";
import type { Moment } from "./engine/moments";
import { addMore } from "./engine/people";
import type { Order, Past, Seen } from "./engine/prompts";
import type { Chat, ChatKind, ParsedChat } from "./engine/types";
import { MOST_MESSAGES } from "./engine/wire";
import { isWriter } from "./engine/writers";
import { Problem, type Mutter, type ReportSummary } from "./shared";

/** How an order is read, what is kept of it, and what earlier ones leave behind. The server and the preview both work this way. */

/** What was asked for, and enough about the chat to show the report after the chat is gone. */
export interface PlacedOrder extends Order {
  /** In words: the question, or the name of the follow-up. */
  asked: string;
  kind: ChatKind;
  people: string[];
  /** Which of the people is the reader. */
  me: number;
  total: number;
  /** When the last message was sent. Only for a single chat. */
  until?: number;
  /** Names of the chats, when more than one was read. */
  chats?: string[];
}

export function requestFrom(order: Order & { asked: string }, chats: Chat[]): PlacedOrder {
  const { chat, parts } = joined(chats);
  return {
    ...order,
    kind: chats[0].kind,
    people: chat.people.map((p) => p.name),
    me: chat.me,
    total: chat.messages.length,
    ...(parts.length > 1 ? { chats: parts.map((p) => p.name) } : { until: chat.messages[chat.messages.length - 1].at }),
  };
}

export const summaryOf = (
  report: Pick<ReportSummary, "id" | "created" | "status" | "shared">,
  request: PlacedOrder,
  doc: ReportDoc | null,
): ReportSummary => ({
  id: report.id,
  created: report.created,
  status: report.status,
  writer: request.writer,
  title: doc?.title ?? "",
  about: request.about ?? null,
  asked: request.asked,
  shared: report.shared,
});

/** Why there is no report, in words for whoever is waiting for it. */
export const PROBLEMS: Record<string, (name: string) => string> = {
  busy: (name) => `${name}'s desk is buried right now. Try again in a few minutes.`,
  refused: (name) => `${name} read this one and wouldn't write about it. A second try sometimes goes differently, and so does another report.`,
  cut: () => "The report was cut off before it was finished. Try again.",
  gone: () => "Something kept interrupting this report. Try again, or order a new one.",
  broken: (name) => `Something broke while ${name} was writing. Try again.`,
};

/** What the writer mutters over which messages. `written` is null when nobody wrote any. */
export function muttersFor({ chat }: Material, moments: Moment[], written: string[] | null, { writer, language }: Order): Mutter[] {
  // The built-in remarks are in English and in Frank's voice, so they only stand in for him.
  const notes = written ?? (writer === "frank" && /^english$/i.test(language) ? moments.map((m) => m.note) : []);
  return moments
    .map((m, i) => ({
      messages: chat.messages.slice(m.from, m.to + 1).map(({ who, at, text, kind }) => ({ who, at, text: text.slice(0, 400), kind })),
      note: notes[i] ?? "",
    }))
    .filter((m) => m.note);
}

/** A report ordered before this one, about the same chat or chats and no others. */
export interface Earlier extends Seen {
  order: Order;
  asked: string;
  counted: boolean;
  /** Null while it isn't finished. */
  doc: ReportDoc | null;
}

const MOST_REREAD = 3;
const LONGEST_REPORT = 14_000;
const MOST_TOLD = 20;

export function pastOf(earlier: Earlier[], ai: boolean): Past {
  // A counted report has nothing to say to someone who can read.
  const finished = earlier.filter((e) => e.doc && !(ai && e.counted));
  const told = earlier.flatMap(({ order }) => [
    ...(order.answers ?? []).filter((a) => a.lasting).map((a) => `${a.question} ${sayAnswer(a)}`),
    order.context ?? "",
  ]);
  const latest = finished[finished.length - 1];
  return {
    reports: finished.slice(-MOST_REREAD).map(({ asked, doc }) => ({ title: doc!.title, asked, text: asText(doc!, "").slice(0, LONGEST_REPORT) })),
    told: [...new Set(told)].filter(Boolean).slice(-MOST_TOLD),
    read: latest ? { total: latest.total, until: latest.until } : null,
  };
}

/** A chat with what another export of it has besides. */
export function withMore(chat: Chat, more: ParsedChat): { chat: Chat; added: number } {
  const result = addMore(chat, more);
  if (!result) throw new Problem("other-chat", `That file doesn't seem to be ${chat.title}. Pick an export of the same chat.`);
  if (!result.added) throw new Problem("nothing-new", "Everything in that file is already here.");
  if (result.chat.messages.length > MOST_MESSAGES) throw new Problem("too-long", "Together that's over a million messages, and that's more than fits here.");
  return result;
}

/** Questions that finished reports left open, newest first. */
export function openQuestions(earlier: Earlier[]): string[] {
  const asked = new Set(earlier.map((e) => e.asked));
  const next = [...earlier].reverse().flatMap((e) => e.doc?.next ?? []);
  return [...new Set(next)].filter((q) => !asked.has(q)).slice(0, 4);
}

/** Makes an order out of whatever a browser sent. The chat it was ordered from comes first. */
export function readOrder(input: Record<string, unknown>, chats: Chat[], reported: boolean): Order & { asked: string } {
  const text = (value: unknown, most: number) => (typeof value === "string" ? value.trim().slice(0, most) : "");
  const writer = text(input.writer, 20);
  if (!isWriter(writer)) throw new Problem("no-writer", "Pick who should write it.");
  // A language name, in any script. Nothing else gets into that part of the prompt.
  const language = text(input.language, 40).replace(/[^\p{L}\p{M}\s()-]/gu, "") || "English";
  const context = text(input.context, 4000);
  const { about } = input;
  if (!about) return { writer, language, context, asked: "" };

  if (!isFollowUp(about)) throw new Problem("unknown-report", "There's no such report. Go back to the chat and pick one from the list.");
  if (about === "across" && chats.length < FEWEST_CHATS) throw new Problem("one-chat", "Pick at least two chats to read together.");
  const [chat] = chats;
  const scene = sceneOf(chat, reported);
  const asks = allAsks(about, scene);
  const answers = readAnswers(input.answers, asks, { people: chat.people, me: chat.me, chats: chatNames(chats) });
  const missing = unanswered(asks, answers);
  if (missing) throw new Problem("no-answer", `This one needs an answer before it can be written: "${missing.question}"`);
  return { writer, language, about, answers, context, asked: askedFor({ about, answers }, scene) };
}
