import type { Row } from "@libsql/client";
import type { ReportDoc } from "../engine/markup";
import type { ChatKind } from "../engine/types";
import { isWriter } from "../engine/writers";
import { Problem, type Mutter, type Order, type ReportStatus, type ReportSummary, type ReportView } from "../shared";
import { EXPIRED, keepLonger, openChat } from "./chats";
import { all, one, run } from "./db";
import { spend } from "./limits";
import { digest, newId, seal, unseal } from "./seal";
import { settings } from "./settings";

/** What was asked for, and enough about the chat to show the report after the chat is gone. */
export interface Request extends Order {
  kind: ChatKind;
  people: string[];
  total: number;
}

/** A report that hasn't been heard from for this long was cut off, by a restart for example. */
export const STALE = 90_000;
export const MOST_TRIES = 4;

export const openRequest = (row: Row) => unseal<Request>(`report:${row.id}:request`, row.request);
const openDoc = (row: Row) => (row.doc ? unseal<ReportDoc>(`report:${row.id}:doc`, row.doc) : null);
const openMutters = (row: Row) => (row.mutters ? unseal<Mutter[]>(`report:${row.id}:mutters`, row.mutters) : []);

const PROBLEMS: Record<string, string> = {
  busy: "Frank's desk is buried right now. Try again in a few minutes.",
  key: "Frank can't get to his desk. Whoever runs this site needs to check its Claude API key or credit.",
  refused: "Frank read this one and put the pen down. He won't write about this chat.",
  cut: "The report was cut off before it was finished. Try again.",
  gone: "Something kept interrupting this report. Try again, or order a new one.",
  broken: "Something broke while Frank was writing. Try again.",
};

export function readOrder(input: Record<string, unknown>): Order {
  const text = (value: unknown, most: number) => (typeof value === "string" ? value.trim().slice(0, most) : "");
  const writer = text(input.writer, 20);
  if (!isWriter(writer)) throw new Problem("no-writer", "Pick who should write it.");
  // A language name, in any script. Nothing else gets into that part of the prompt.
  const language = text(input.language, 40).replace(/[^\p{L}\p{M}\s()-]/gu, "") || "English";
  return { writer, language, question: text(input.question, 500), context: text(input.context, 4000) };
}

export async function orderReport(owner: string, chatId: string, order: Order, address: string): Promise<string> {
  const chat = await openChat(chatId, owner);
  const s = settings();
  const now = Date.now();
  const busy = await one(
    "SELECT COUNT(*) AS n FROM reports WHERE owner = ? AND status IN ('waiting', 'writing') AND beat > ?",
    owner,
    now - STALE,
  );
  if (Number(busy?.n) >= 2) throw new Problem("busy", "Two reports are already being written for you. Let one of them finish.", 429);
  if (s.ai) {
    await spend([
      { key: `owner:${owner}`, most: s.visitorDaily, message: `That's ${s.visitorDaily} reports today, which is as many as one person gets. Come back tomorrow.` },
      { key: `address:${digest(address)}`, most: s.addressDaily, message: "Too many reports have been ordered from your network today. Come back tomorrow." },
      { key: "everyone", most: s.totalDaily, message: "Frank has written all the reports he can today. He starts again tomorrow." },
    ]);
  }
  const id = newId();
  const request: Request = { ...order, kind: chat.kind, people: chat.people.map((p) => p.name), total: chat.messages.length };
  await run(
    "INSERT INTO reports (id, chat, owner, created, status, beat, counted, request) VALUES (?, ?, ?, ?, 'waiting', ?, ?, ?)",
    id,
    chatId,
    owner,
    now,
    now,
    s.ai ? 0 : 1,
    seal(`report:${id}:request`, request),
  );
  await keepLonger(chatId);
  return id;
}

function summary(row: Row, request: Request, doc: ReportDoc | null): ReportSummary {
  return {
    id: String(row.id),
    created: Number(row.created),
    status: row.status as ReportStatus,
    writer: request.writer,
    title: doc?.title ?? "",
    question: request.question ?? "",
    shared: Boolean(Number(row.shared)),
  };
}

export async function summaries(owner: string, chatId?: string): Promise<Map<string, ReportSummary[]>> {
  const rows = chatId
    ? await all("SELECT * FROM reports WHERE owner = ? AND chat = ? ORDER BY created", owner, chatId)
    : await all("SELECT * FROM reports WHERE owner = ? ORDER BY created", owner);
  const byChat = new Map<string, ReportSummary[]>();
  for (const row of rows) {
    const list = byChat.get(String(row.chat)) ?? [];
    list.push(summary(row, openRequest(row), openDoc(row)));
    byChat.set(String(row.chat), list);
  }
  return byChat;
}

/** Questions that finished reports about this chat left open, newest first. */
export async function openQuestions(chatId: string): Promise<string[]> {
  const rows = await all("SELECT * FROM reports WHERE chat = ? AND status = 'done' ORDER BY created DESC LIMIT 5", chatId);
  const asked = new Set(rows.map((row) => openRequest(row).question));
  const next = rows.flatMap((row) => openDoc(row)?.next ?? []);
  return [...new Set(next)].filter((q) => !asked.has(q)).slice(0, 4);
}

const NOT_FOUND = () =>
  new Problem("no-report", "There's no report here, or the person it belongs to hasn't shared it.", 404);

/** What this visitor is allowed to see of a report. `needsHelp` means the writing was cut off and should be restarted. */
export async function viewReport(id: string, owner: string | null): Promise<{ view: ReportView; needsHelp: boolean }> {
  const row = await one("SELECT * FROM reports WHERE id = ?", id);
  if (!row) throw NOT_FOUND();
  const mine = owner !== null && row.owner === owner;
  if (!mine && !Number(row.shared)) throw NOT_FOUND();

  const unfinished = row.status === "waiting" || row.status === "writing";
  const stale = unfinished && Number(row.beat) < Date.now() - STALE;
  if (stale && Number(row.tries) >= MOST_TRIES) {
    await run("UPDATE reports SET status = 'failed', problem = 'gone' WHERE id = ? AND beat = ?", id, row.beat);
    row.status = "failed";
    row.problem = "gone";
  }

  const request = openRequest(row);
  const doc = openDoc(row);
  const chat = mine ? await one("SELECT expires, body IS NOT NULL AS kept FROM chats WHERE id = ?", row.chat) : undefined;
  return {
    needsHelp: stale && row.status !== "failed",
    view: {
      ...summary(row, request, doc),
      mine,
      kind: request.kind,
      // The question can be private. People the report was shared with only see what was written.
      question: mine ? (request.question ?? "") : "",
      counted: Boolean(Number(row.counted)),
      doc,
      mutters: row.status === "done" || !mine ? [] : openMutters(row),
      people: request.people,
      messageCount: request.total,
      problem: row.status === "failed" ? (PROBLEMS[String(row.problem)] ?? PROBLEMS.broken) : null,
      chatId: mine ? String(row.chat) : null,
      chatGone: !chat || !Number(chat.kept) || Number(chat.expires) < Date.now(),
    },
  };
}

export async function retryReport(id: string, owner: string): Promise<void> {
  const row = await one("SELECT chat, status FROM reports WHERE id = ? AND owner = ?", id, owner);
  if (!row) throw NOT_FOUND();
  if (row.status !== "failed") return;
  const chat = await one("SELECT expires, body IS NOT NULL AS kept FROM chats WHERE id = ?", row.chat);
  if (!chat || !Number(chat.kept) || Number(chat.expires) < Date.now()) throw EXPIRED();
  const s = settings();
  // It doesn't count towards their own limit, but it does cost money to run.
  if (s.ai) {
    await spend([
      { key: `retry:${id}`, most: 5, message: "That's enough tries for one day. Order a new report tomorrow." },
      { key: "everyone", most: s.totalDaily, message: "Frank has written all the reports he can today. He starts again tomorrow." },
    ]);
  }
  await run(
    "UPDATE reports SET status = 'waiting', beat = ?, tries = 0, problem = NULL, doc = NULL, mutters = NULL, counted = ? WHERE id = ? AND status = 'failed'",
    Date.now(),
    s.ai ? 0 : 1,
    id,
  );
}

export async function shareReport(id: string, owner: string, shared: boolean): Promise<void> {
  const changed = await run("UPDATE reports SET shared = ? WHERE id = ? AND owner = ?", shared ? 1 : 0, id, owner);
  if (!changed) throw NOT_FOUND();
}

export async function deleteReport(id: string, owner: string): Promise<void> {
  if (!(await run("DELETE FROM reports WHERE id = ? AND owner = ?", id, owner))) throw NOT_FOUND();
}
