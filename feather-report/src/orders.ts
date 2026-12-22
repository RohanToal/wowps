import { allAsks, askedFor, FEWEST_CHATS, isFollowUp, readAnswers, sayAnswer, sceneOf, unanswered } from "./engine/followups";
import { asText, type ReportDoc } from "./engine/markup";
import { chatNames } from "./engine/material";
import type { Order, Past } from "./engine/prompts";
import type { Chat } from "./engine/types";
import { isWriter } from "./engine/writers";
import { Problem } from "./shared";

/** How an order is read, and what earlier ones leave behind. The server and the preview both work this way. */

/** A report ordered before this one, about the same chat or chats and no others. */
export interface Earlier {
  order: Order;
  asked: string;
  /** How many messages it was written from. */
  total: number;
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
  return {
    reports: finished.slice(-MOST_REREAD).map(({ asked, doc }) => ({ title: doc!.title, asked, text: asText(doc!, "").slice(0, LONGEST_REPORT) })),
    told: [...new Set(told)].filter(Boolean).slice(-MOST_TOLD),
    read: finished[finished.length - 1]?.total ?? null,
  };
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
