import type { MessageKind, ParsedChat, RawMessage } from "../types";
import { wallClock } from "./dates";
import { Sqlite } from "./sqlite";

/** One conversation inside a file that holds many. */
export interface Conversation {
  id: string;
  title: string;
  count: number;
  last: number;
  open(): Promise<ParsedChat>;
}

const ME = "Me";
const APPLE_EPOCH = Date.UTC(2001, 0, 1);

/** Seconds since 2001 on old systems, nanoseconds since 2001 on new ones. */
function appleTime(value: unknown): number {
  const n = Number(value) || 0;
  return APPLE_EPOCH + (n > 1e12 ? n / 1e6 : n * 1000);
}

/**
 * Newer versions of macOS leave the text column empty and keep the message in an archived
 * attributed string. The plain text follows the class name, with its length in front.
 */
export function textFromArchive(blob: Uint8Array): string {
  const marker = [0x4e, 0x53, 0x53, 0x74, 0x72, 0x69, 0x6e, 0x67]; // "NSString"
  let i = -1;
  outer: for (let p = 0; p + marker.length < blob.length; p++) {
    for (let k = 0; k < marker.length; k++) if (blob[p + k] !== marker[k]) continue outer;
    i = p + marker.length;
    break;
  }
  if (i < 0) return "";
  const plus = blob.indexOf(0x2b, i);
  if (plus < 0 || plus - i > 10) return "";
  let at = plus + 1;
  let length = blob[at++];
  if (length === 0x81) {
    length = blob[at] | (blob[at + 1] << 8);
    at += 2;
  } else if (length === 0x82) {
    length = (blob[at] | (blob[at + 1] << 8) | (blob[at + 2] << 16) | (blob[at + 3] << 24)) >>> 0;
    at += 4;
  }
  return new TextDecoder().decode(blob.subarray(at, at + length));
}

function kindFromMime(mime: string, sticker: boolean): MessageKind {
  if (sticker) return "sticker";
  if (mime === "image/gif") return "gif";
  if (mime.startsWith("image/")) return "photo";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "voice";
  return mime ? "file" : "media";
}

export async function openMessagesDb(db: Blob, wal?: Blob): Promise<Conversation[]> {
  const file = await Sqlite.open(db, wal);

  const handles = new Map<number, string>();
  await file.scan("handle", ["ROWID", "id"], ([id, name]) => handles.set(Number(id), String(name)));

  const members = new Map<number, Set<string>>();
  await file.scan("chat_handle_join", ["chat_id", "handle_id"], ([chat, handle]) => {
    const name = handles.get(Number(handle));
    if (!name) return;
    if (!members.has(Number(chat))) members.set(Number(chat), new Set());
    members.get(Number(chat))!.add(name);
  });

  interface Thread {
    title: string;
    chats: Set<number>;
    count: number;
    last: number;
  }
  // The same person over iMessage and SMS is two rows. Put them back together.
  const threads = new Map<string, Thread>();
  const threadOf = new Map<number, Thread>();
  await file.scan("chat", ["ROWID", "chat_identifier", "display_name"], ([id, identifier, display]) => {
    const chat = Number(id);
    const key = String(identifier ?? chat);
    const people = [...(members.get(chat) ?? [])];
    let thread = threads.get(key);
    if (!thread) {
      const title = String(display ?? "").trim() || people.slice(0, 4).join(", ") || key;
      thread = { title, chats: new Set(), count: 0, last: 0 };
      threads.set(key, thread);
    }
    thread.chats.add(chat);
    threadOf.set(chat, thread);
  });

  await file.scan("chat_message_join", ["chat_id", "message_date"], ([chat, date]) => {
    const thread = threadOf.get(Number(chat));
    if (!thread) return;
    thread.count++;
    thread.last = Math.max(thread.last, wallClock(appleTime(date)));
  });

  return [...threads]
    .filter(([, t]) => t.count > 0)
    .sort(([, a], [, b]) => b.count - a.count)
    .map(([id, t]) => ({
      id,
      title: t.title,
      count: t.count,
      last: t.last,
      open: () => readThread(file, t.title, t.chats, handles, new Set([...t.chats].flatMap((c) => [...(members.get(c) ?? [])]))),
    }));
}

async function readThread(
  file: Sqlite,
  title: string,
  chats: Set<number>,
  handles: Map<number, string>,
  members: Set<string>,
): Promise<ParsedChat> {
  // Some messages don't say who sent them. With only one other person in the chat, that's no mystery.
  const other = members.size === 1 ? [...members][0] : "Unknown sender";
  const wanted = new Set<number>();
  await file.scan("chat_message_join", ["chat_id", "message_id"], ([chat, message]) => {
    if (chats.has(Number(chat))) wanted.add(Number(message));
  });

  const attachmentOf = new Map<number, number>();
  await file.scan("message_attachment_join", ["message_id", "attachment_id"], ([message, attachment]) => {
    if (wanted.has(Number(message))) attachmentOf.set(Number(message), Number(attachment));
  });
  const kinds = new Map<number, MessageKind>();
  const attachments = new Set(attachmentOf.values());
  await file.scan("attachment", ["ROWID", "mime_type", "is_sticker"], ([id, mime, sticker]) => {
    if (attachments.has(Number(id))) kinds.set(Number(id), kindFromMime(String(mime ?? ""), sticker === 1));
  });

  const messages: RawMessage[] = [];
  const columns = [
    "ROWID",
    "text",
    "attributedBody",
    "handle_id",
    "date",
    "is_from_me",
    "item_type",
    "associated_message_type",
    "is_audio_message",
    "date_retracted",
    "balloon_bundle_id",
  ];
  await file.scan("message", columns, (row) => {
    const [id, text, archive, handle, date, mine, item, reaction, audio, retracted, balloon] = row;
    if (!wanted.has(Number(id))) return;
    if (Number(item ?? 0) !== 0) return; // someone joined, left or renamed the group
    if (Number(reaction ?? 0) >= 1000) return; // tapbacks are rows too
    const from = mine === 1 ? ME : (handles.get(Number(handle)) ?? other);
    let body = typeof text === "string" ? text : archive instanceof Uint8Array ? textFromArchive(archive) : "";
    body = body.replace(/[\ufffc\ufffd]/g, "").trim();
    let kind: MessageKind = "text";
    const attachment = attachmentOf.get(Number(id));
    if (attachment !== undefined) kind = kinds.get(attachment) ?? "media";
    if (audio === 1) kind = "voice";
    if (typeof balloon === "string" && !/URLBalloonProvider/.test(balloon)) kind = "media";
    if (Number(retracted ?? 0) > 0) {
      kind = "deleted";
      body = "";
    }
    if (kind === "text" && !body) kind = "empty";
    messages.push({ at: wallClock(appleTime(date)), from, text: body, kind });
  });
  messages.sort((a, b) => a.at - b.at);
  return { source: "imessage", title, messages, me: ME };
}

/** Text files made by the free imessage-exporter tool. */
const EXPORTER_DATE =
  /^([A-Z][a-z]{2} \d{1,2}, \d{4})\s+(\d{1,2}):(\d{2}):(\d{2}) ([AP]M)(?: \(.*\))?$/;

export function looksLikeExporterText(text: string): boolean {
  return text.slice(0, 8000).split(/\r?\n/).filter((l) => EXPORTER_DATE.test(l)).length >= 2;
}

export function parseExporterText(text: string, fileName: string): ParsedChat {
  const messages: RawMessage[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = EXPORTER_DATE.exec(lines[i]);
    if (!m) continue;
    const from = lines[i + 1]?.trim();
    if (!from) continue;
    const body: string[] = [];
    let j = i + 2;
    // Replies are repeated, indented, under the message they answer. They also appear on their own.
    for (; j < lines.length && !EXPORTER_DATE.test(lines[j]); j++) {
      if (/^(Tapbacks|Reactions|Stickers):$/.test(lines[j])) break;
      if (/^ {4}/.test(lines[j])) continue;
      if (/^This message responded to an earlier message\.$/.test(lines[j])) continue;
      body.push(lines[j]);
    }
    const at =
      Date.parse(`${m[1]} UTC`) +
      ((((Number(m[2]) % 12) + (m[5] === "PM" ? 12 : 0)) * 60 + Number(m[3])) * 60 + Number(m[4])) * 1000;
    let kind: MessageKind = "text";
    const words = body.filter((line) => {
      const file = /^(?:\/|~\/|attachments\/).*\.(\w{2,5})$/i.exec(line.trim());
      if (!file) return true;
      kind = /^(jpe?g|png|heic|webp)$/i.test(file[1])
        ? "photo"
        : /^(mov|mp4)$/i.test(file[1])
          ? "video"
          : /^(caf|m4a|amr|mp3)$/i.test(file[1])
            ? "voice"
            : "file";
      return false;
    });
    const said = words.join("\n").trim();
    if (kind === "text" && !said) kind = "empty";
    messages.push({ at, from, text: said, kind });
  }
  const title = fileName.replace(/\.txt$/i, "").trim() || null;
  return { source: "imessage", title, messages, me: messages.some((m) => m.from === ME) ? ME : undefined };
}

/** Spreadsheets made by iMazing, the usual way to get iMessages off a phone without a Mac. */
export function looksLikeMessagesCsv(text: string): boolean {
  const head = text.slice(0, 600).split(/\r?\n/)[0];
  return /message date/i.test(head) && /sender (name|id)/i.test(head) && /\btext\b/i.test(head);
}

export function parseMessagesCsv(text: string): Conversation[] {
  const [head, ...rows] = csvRows(text.replace(/^\ufeff/, ""));
  const column = (name: string) => head.findIndex((h) => h.trim().toLowerCase() === name);
  const at = {
    session: column("chat session"),
    date: column("message date"),
    service: column("service"),
    type: column("type"),
    id: column("sender id"),
    name: column("sender name"),
    text: column("text"),
    attachment: column("attachment type"),
  };
  const chats = new Map<string, ParsedChat>();
  for (const row of rows) {
    const when = Date.parse(`${(row[at.date] ?? "").trim().replace(" ", "T")}Z`);
    if (Number.isNaN(when) || /notification/i.test(row[at.type] ?? "")) continue;
    const title = row[at.session]?.trim() || "Messages";
    if (!chats.has(title)) {
      const whatsapp = /whatsapp/i.test(row[at.service] ?? "");
      chats.set(title, { source: whatsapp ? "whatsapp" : "imessage", title, messages: [], me: ME });
    }
    const mine = /outgoing/i.test(row[at.type] ?? "");
    const from = mine ? ME : row[at.name]?.trim() || row[at.id]?.trim();
    if (!from) continue;
    const said = (row[at.text] ?? "").trim();
    const attached = (row[at.attachment] ?? "").trim().toLowerCase();
    const kind: MessageKind = !attached
      ? said
        ? "text"
        : "empty"
      : /image|photo/.test(attached)
        ? "photo"
        : /video/.test(attached)
          ? "video"
          : /audio|voice/.test(attached)
            ? "voice"
            : "file";
    chats.get(title)!.messages.push({ at: when, from, text: said, kind });
  }
  return [...chats]
    .filter(([, c]) => c.messages.length > 0)
    .sort(([, a], [, b]) => b.messages.length - a.messages.length)
    .map(([title, chat]) => ({
      id: title,
      title,
      count: chat.messages.length,
      last: chat.messages[chat.messages.length - 1].at,
      open: async () => chat,
    }));
}

function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}
