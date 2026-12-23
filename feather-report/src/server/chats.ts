import type { InValue, Row } from "@libsql/client";
import type { ParsedChat, Chat, ChatKind, Person, Source } from "../engine/types";
import { addNewer } from "../engine/people";
import { measure } from "../engine/stats";
import { openQuestions, pastOf } from "../orders";
import { Problem, type ChatDetail, type ChatNumbers, type ChatSummary } from "../shared";
import { all, one, run, together } from "./db";
import { earlierReports, summaries } from "./reports";
import { newId, seal, unseal } from "./seal";
import { settings } from "./settings";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** What is known about a chat without opening its messages. Once those are gone, only the first four stay. */
interface About {
  title: string;
  kind: ChatKind;
  source: Source;
  total: number;
  people?: Person[];
  me?: number;
  from?: number;
  to?: number;
}

type Body = Chat["messages"];

const about = (chat: Chat): About => ({
  title: chat.title,
  kind: chat.kind,
  source: chat.source,
  total: chat.messages.length,
  people: chat.people,
  me: chat.me,
  from: chat.messages[0].at,
  to: chat.messages[chat.messages.length - 1].at,
});

const openAbout = (row: Row) => unseal<About>(`chat:${row.id}:about`, row.about);

export async function saveChat(owner: string, chat: Chat): Promise<string> {
  const id = newId();
  const now = Date.now();
  await run(
    "INSERT INTO chats (id, owner, created, expires, about, body) VALUES (?, ?, ?, ?, ?, ?)",
    id,
    owner,
    now,
    now + settings().keepHoursUnused * HOUR,
    seal(`chat:${id}:about`, about(chat)),
    seal(`chat:${id}:body`, chat.messages),
  );
  return id;
}

const NOT_FOUND = () => new Problem("no-chat", "That chat isn't here. It may have been deleted.", 404);
export const EXPIRED = () =>
  new Problem("expired", "The messages in this chat have been deleted, as promised. Upload it again to ask for more.", 410);

/** Opens a chat's messages. Without an owner it is the server asking, to write a report. */
export async function openChat(id: string, owner?: string): Promise<Chat> {
  const row = await one("SELECT * FROM chats WHERE id = ?", id);
  if (!row || (owner !== undefined && row.owner !== owner)) throw NOT_FOUND();
  const a = openAbout(row);
  if (!row.body || Number(row.expires) < Date.now() || !a.people) throw EXPIRED();
  return {
    kind: a.kind,
    source: a.source,
    title: a.title,
    people: a.people,
    me: a.me!,
    messages: unseal<Body>(`chat:${id}:body`, row.body),
  };
}

/** Every report buys the chat another week. */
export async function keepLonger(id: string): Promise<void> {
  await run("UPDATE chats SET expires = MAX(expires, ?) WHERE id = ?", Date.now() + settings().keepDays * DAY, id);
}

export async function listChats(owner: string): Promise<ChatSummary[]> {
  const rows = await all("SELECT id, created, expires, about, body IS NOT NULL AS kept FROM chats WHERE owner = ? ORDER BY created DESC", owner);
  const reports = await summaries(owner);
  return rows.map((row) => {
    const a = openAbout(row);
    const live = Boolean(Number(row.kept)) && Number(row.expires) > Date.now();
    return {
      id: String(row.id),
      title: a.title,
      kind: a.kind,
      source: a.source,
      total: a.total,
      created: Number(row.created),
      expires: live ? Number(row.expires) : null,
      reports: reports.get(String(row.id)) ?? [],
    };
  });
}

export async function describeChat(id: string, owner: string): Promise<ChatDetail> {
  const row = await one("SELECT * FROM chats WHERE id = ? AND owner = ?", id, owner);
  if (!row) throw NOT_FOUND();
  const a = openAbout(row);
  const live = Boolean(row.body) && Number(row.expires) > Date.now();
  const earlier = await earlierReports([id]);
  const past = pastOf(earlier, settings().ai);
  return {
    id,
    title: a.title,
    kind: a.kind,
    source: a.source,
    total: a.total,
    created: Number(row.created),
    expires: live ? Number(row.expires) : null,
    reports: (await summaries(owner, id)).get(id) ?? [],
    ideas: openQuestions(earlier),
    reported: past.read !== null,
    told: past.told,
    people: live ? (a.people ?? []) : [],
    me: a.me ?? 0,
    from: a.from ?? 0,
    to: a.to ?? 0,
  };
}

export async function chatNumbers(id: string, owner: string): Promise<ChatNumbers> {
  const chat = await openChat(id, owner);
  return { title: chat.title, kind: chat.kind, people: chat.people, me: chat.me, stats: measure(chat) };
}

export async function addMessages(id: string, owner: string, newer: ParsedChat): Promise<{ added: number }> {
  const before = await openChat(id, owner);
  const { chat, added } = addNewer(before, newer);
  if (added === 0) throw new Problem("nothing-new", "There is nothing in that file newer than what is already here.");
  await run(
    "UPDATE chats SET about = ?, body = ? WHERE id = ? AND owner = ?",
    seal(`chat:${id}:about`, about(chat)),
    seal(`chat:${id}:body`, chat.messages),
    id,
    owner,
  );
  return { added };
}

/** Takes every report that was written from it along, also the ones that read other chats as well. */
export async function deleteChat(id: string, owner: string): Promise<void> {
  const reports = await all("SELECT id FROM reports WHERE owner = ? AND id IN (SELECT report FROM readings WHERE chat = ?)", owner, id);
  await together(
    ...reports.flatMap((r): [string, InValue][] => [
      ["DELETE FROM readings WHERE report = ?", r.id],
      ["DELETE FROM reports WHERE id = ?", r.id],
    ]),
    ["DELETE FROM chats WHERE id = ? AND owner = ?", id, owner],
  );
}

/** Deletes what has run out. Nothing past its date is ever shown, even before this has run. */
export async function tidy(now = Date.now()): Promise<{ emptied: number; removed: number }> {
  const removed = await run(
    "DELETE FROM chats WHERE expires < ? AND NOT EXISTS (SELECT 1 FROM readings WHERE readings.chat = chats.id)",
    now,
  );
  const over = await all(
    `SELECT id, about FROM chats WHERE expires < ? AND body IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM readings JOIN reports ON reports.id = readings.report
       WHERE readings.chat = chats.id AND reports.status IN ('waiting', 'writing') AND reports.beat > ?
     )`,
    now,
    now - DAY,
  );
  for (const row of over) {
    const { title, kind, source, total } = openAbout(row);
    const args: InValue[] = [seal(`chat:${row.id}:about`, { title, kind, source, total } satisfies About), String(row.id)];
    await run("UPDATE chats SET body = NULL, about = ? WHERE id = ?", ...args);
  }
  // Notes on a chat, left behind by a report that never got finished, go when the messages do.
  await run(
    `UPDATE reports SET reading = NULL WHERE reading IS NOT NULL AND EXISTS (
       SELECT 1 FROM readings JOIN chats ON chats.id = readings.chat WHERE readings.report = reports.id AND chats.body IS NULL
     )`,
  );
  await run("DELETE FROM sessions WHERE expires < ?", now);
  await run("DELETE FROM codes WHERE expires < ?", now);
  await run("DELETE FROM uses WHERE day < ?", Math.floor(now / DAY) - 2);
  await run(
    `DELETE FROM owners WHERE email IS NULL AND created < ?
     AND NOT EXISTS (SELECT 1 FROM chats WHERE chats.owner = owners.id)
     AND NOT EXISTS (SELECT 1 FROM reports WHERE reports.owner = owners.id)
     AND NOT EXISTS (SELECT 1 FROM sessions WHERE sessions.owner = owners.id)`,
    now - 2 * DAY,
  );
  return { emptied: over.length, removed };
}
