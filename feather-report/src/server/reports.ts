import type { Row } from "@libsql/client";
import { feelsUnsafe, MOST_CHATS } from "../engine/followups";
import type { ReportDoc } from "../engine/markup";
import type { Notes, Order } from "../engine/prompts";
import type { Progress } from "../engine/reading";
import { chatTokens } from "../engine/transcript";
import type { Chat } from "../engine/types";
import { WRITERS } from "../engine/writers";
import { pastOf, PROBLEMS, readOrder, requestFrom, summaryOf, type Earlier, type PlacedOrder } from "../orders";
import { Problem, type Mutter, type ReportStatus, type ReportSummary, type ReportView } from "../shared";
import { EXPIRED, keepLonger, openChat } from "./chats";
import { all, one, run, together } from "./db";
import { spend } from "./limits";
import { digest, newId, seal, unseal } from "./seal";
import { settings } from "./settings";

/** A report that hasn't been heard from for this long was cut off, by a restart for example. */
export const STALE = 90_000;
export const MOST_TRIES = 4;
const MOST_AT_ONCE = 5;
/** What a chat of this many tokens costs to read, counts as one report towards what the site can do in a day. */
const ONE_REPORT = 500_000;

export const openRequest = (row: Row) => unseal<PlacedOrder>(`report:${row.id}:request`, row.request);
const openDoc = (row: Row) => (row.doc ? unseal<ReportDoc>(`report:${row.id}:doc`, row.doc) : null);

/** How far somebody has got with a chat that is read in parts. It's gone once the report is there. */
export interface Reading extends Progress {
  notes: Notes[];
}
export const sealReading = (id: string, reading: Reading) => seal(`report:${id}:reading`, reading);
export const openReading = (row: Row) => (row.reading ? unseal<Reading>(`report:${row.id}:reading`, row.reading) : null);
const openMutters = (row: Row) => (row.mutters ? unseal<Mutter[]>(`report:${row.id}:mutters`, row.mutters) : []);

const KEY_PROBLEM = (name: string) => `${name} can't get to the desk. Whoever runs this site needs to check its Claude API key or credit.`;

const holders = (list: unknown[]) => list.map(() => "?").join(", ");

/** Reports about these chats and no others, oldest first. What was said about any other chat stays with that chat. */
export async function earlierReports(chats: string[], except = ""): Promise<Earlier[]> {
  const rows = await all(
    `SELECT * FROM reports WHERE id != ? AND id IN (SELECT report FROM readings WHERE chat IN (${holders(chats)}))
     AND NOT EXISTS (SELECT 1 FROM readings WHERE report = reports.id AND chat NOT IN (${holders(chats)}))
     ORDER BY created DESC LIMIT 60`,
    except,
    ...chats,
    ...chats,
  );
  return rows.reverse().map((row) => {
    const { asked, total, until, ...order } = openRequest(row);
    return { order, asked, total, until, counted: Boolean(Number(row.counted)), doc: row.status === "done" ? openDoc(row) : null };
  });
}

/** The chats a report is written from, the one it was ordered from first. */
export async function chatsRead(report: string): Promise<string[]> {
  return (await all("SELECT chat FROM readings WHERE report = ? ORDER BY place", report)).map((row) => String(row.chat));
}

export async function orderReport(owner: string, chatId: string, input: Record<string, unknown>, address: string): Promise<string> {
  await notTooMany(owner);
  const others = input.about === "across" && Array.isArray(input.with) ? input.with.filter((id) => typeof id === "string") : [];
  const ids = [...new Set<string>([chatId, ...others])];
  if (ids.length > MOST_CHATS) throw new Problem("many-chats", "Five chats is the most that can be read together.");
  const chats = await Promise.all(ids.map((id) => openChat(id, owner)));
  return place(owner, ids, chats, readOrder(input, chats, pastOf(await earlierReports(ids), settings().ai).read !== null), address);
}

/** Orders a finished report once more, as a new one. The old one stays. */
export async function orderAgain(owner: string, id: string, address: string): Promise<string> {
  const row = await one("SELECT * FROM reports WHERE id = ? AND owner = ?", id, owner);
  if (!row) throw NOT_FOUND();
  await notTooMany(owner);
  const ids = await chatsRead(id);
  const { writer, language, about, answers, context, asked } = openRequest(row);
  return place(owner, ids, await Promise.all(ids.map((c) => openChat(c, owner))), { writer, language, about, answers, context, asked }, address);
}

async function notTooMany(owner: string): Promise<void> {
  const busy = await one(
    "SELECT COUNT(*) AS n FROM reports WHERE owner = ? AND status IN ('waiting', 'writing') AND beat > ?",
    owner,
    Date.now() - STALE,
  );
  if (Number(busy?.n) >= MOST_AT_ONCE) {
    throw new Problem("busy", "Five reports are already being written for you. Let one of them finish.", 429);
  }
}

async function place(owner: string, ids: string[], chats: Chat[], order: Order & { asked: string }, address: string): Promise<string> {
  const s = settings();
  const now = Date.now();
  if (s.ai) {
    await spend([
      { key: `owner:${owner}`, most: s.visitorDaily, message: `That's ${s.visitorDaily} reports today, which is as many as one person gets. Come back tomorrow.` },
      { key: `address:${digest(address)}`, most: s.addressDaily, message: "Too many reports have been ordered from your network today. Come back tomorrow." },
      {
        key: "everyone",
        most: s.totalDaily,
        message: "Every report this site can write in a day has been written. Come back tomorrow.",
        // Every message gets read, so a very long chat costs as much as several ordinary ones.
        uses: Math.ceil(chats.reduce((n, c) => n + chatTokens(c), 0) / ONE_REPORT),
      },
    ]);
  }
  const id = newId();
  await together(
    [
      "INSERT INTO reports (id, chat, owner, created, status, beat, counted, request) VALUES (?, ?, ?, ?, 'waiting', ?, ?, ?)",
      id,
      ids[0],
      owner,
      now,
      now,
      s.ai ? 0 : 1,
      seal(`report:${id}:request`, requestFrom(order, chats)),
    ],
    ...ids.map((c, place): [string, ...(string | number)[]] => ["INSERT INTO readings (report, chat, place) VALUES (?, ?, ?)", id, c, place]),
  );
  for (const c of ids) await keepLonger(c);
  return id;
}

const summary = (row: Row, request: PlacedOrder, doc: ReportDoc | null): ReportSummary =>
  summaryOf({ id: String(row.id), created: Number(row.created), status: row.status as ReportStatus, shared: Boolean(Number(row.shared)) }, request, doc);

/** Every report under every chat it was written from. */
export async function summaries(owner: string, chatId?: string): Promise<Map<string, ReportSummary[]>> {
  const rows = await all(
    `SELECT reports.*, readings.chat AS under FROM readings JOIN reports ON reports.id = readings.report
     WHERE reports.owner = ? ${chatId ? "AND readings.chat = ?" : ""} ORDER BY reports.created`,
    owner,
    ...(chatId ? [chatId] : []),
  );
  const byChat = new Map<string, ReportSummary[]>();
  for (const row of rows) {
    const list = byChat.get(String(row.under)) ?? [];
    list.push(summary(row, openRequest(row), openDoc(row)));
    byChat.set(String(row.under), list);
  }
  return byChat;
}

const NOT_FOUND = () =>
  new Problem("no-report", "There's no report here, or the person it belongs to hasn't shared it.", 404);

/** False when the messages of any chat it needs have been deleted. */
async function readable(report: string): Promise<boolean> {
  const row = await one(
    `SELECT COUNT(*) AS n FROM readings LEFT JOIN chats ON chats.id = readings.chat
     WHERE report = ? AND (chats.body IS NULL OR chats.expires < ?)`,
    report,
    Date.now(),
  );
  return Number(row?.n) === 0;
}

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
  const reading = mine ? openReading(row) : null;
  const { name } = WRITERS[request.writer];
  return {
    needsHelp: stale && row.status !== "failed",
    view: {
      ...summary(row, request, doc),
      mine,
      kind: request.kind,
      ...(!mine && { about: null, asked: "" }),
      counted: Boolean(Number(row.counted)),
      doc,
      mutters: row.status === "done" || !mine ? [] : openMutters(row),
      progress: reading && { read: reading.read, until: reading.until },
      people: request.people,
      me: request.me,
      messageCount: request.total,
      chats: request.chats ?? [],
      problem: row.status === "failed" ? (row.problem === "key" ? KEY_PROBLEM : (PROBLEMS[String(row.problem)] ?? PROBLEMS.broken))(name) : null,
      chatIds: mine ? await chatsRead(id) : [],
      chatGone: !mine || !(await readable(id)),
      unsafe: mine && feelsUnsafe(request.answers),
    },
  };
}

export async function retryReport(id: string, owner: string): Promise<void> {
  const row = await one("SELECT status FROM reports WHERE id = ? AND owner = ?", id, owner);
  if (!row) throw NOT_FOUND();
  if (row.status !== "failed") return;
  if (!(await readable(id))) throw EXPIRED();
  const s = settings();
  // It doesn't count towards their own limit, but it does cost money to run.
  if (s.ai) {
    await spend([
      { key: `retry:${id}`, most: 5, message: "That's enough tries for one day. Order a new report tomorrow." },
      { key: "everyone", most: s.totalDaily, message: "Every report this site can write in a day has been written. Come back tomorrow." },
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
  const [, deleted] = await together(
    ["DELETE FROM readings WHERE report IN (SELECT id FROM reports WHERE id = ? AND owner = ?)", id, owner],
    ["DELETE FROM reports WHERE id = ? AND owner = ?", id, owner],
  );
  if (!deleted) throw NOT_FOUND();
}
