import type { ParsedChat } from "../types";
import { ImportError } from "./errors";
import {
  looksLikeExporterText,
  looksLikeMessagesCsv,
  openMessagesDb,
  parseExporterText,
  parseMessagesCsv,
  type Conversation,
} from "./imessage";
import { looksLikeKakao, parseKakao } from "./kakao";
import { looksLikeLine, parseLine } from "./line";
import { fixMojibake, isMetaThread, metaPeople, parseMeta, type MetaThread } from "./meta";
import { isSqlite } from "./sqlite";
import { isTelegramChat, parseTelegram, type TelegramChat } from "./telegram";
import { looksLikeWhatsApp, parseWhatsApp } from "./whatsapp";
import { readZip, type ZipEntry } from "./zip";

export { ImportError } from "./errors";
export type { Conversation } from "./imessage";

export const MIN_MESSAGES = 30;

/** An export holds one chat, or a whole account's worth to choose from. */
export type Opened = { type: "chat"; chat: ParsedChat } | { type: "choose"; conversations: Conversation[] };

export async function openExport(files: File[]): Promise<Opened> {
  if (files.length === 0) throw new ImportError("empty");
  const wal = files.find((f) => /-wal$/i.test(f.name));
  const main = files.filter((f) => !/-(wal|shm)$/i.test(f.name));
  const [first] = main;
  if (!first) throw new ImportError("not-an-export");
  if (first.size === 0) throw new ImportError("empty");

  if (await isSqlite(first)) return choose(await openMessagesDb(first, wal));
  if (await isZip(first)) return openZip(first);
  if (main.length > 1 && main.every((f) => /\.json$/i.test(f.name))) {
    // message_1.json, message_2.json… picked together
    const parts = await Promise.all(main.map((f) => f.text().then(parseJson)));
    const threads = parts.filter(isMetaThread);
    if (threads.length) return one(parseMeta(threads, metaSource(threads, main[0].name)));
  }
  return openText(await first.text(), first.name);
}

async function isZip(file: Blob): Promise<boolean> {
  const magic = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return magic[0] === 0x50 && magic[1] === 0x4b;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function openText(text: string, name: string): Opened {
  const start = text.slice(0, 600).trimStart();
  if (/^(<!doctype html|<html)/i.test(start)) throw new ImportError("html-export");

  if (/^\ufeff?[[{]/.test(start) && !/^\[\d/.test(start)) {
    const json = parseJson(text.replace(/^\ufeff/, ""));
    if (isTelegramChat(json)) return one(parseTelegram(json));
    if (isMetaThread(json)) return one(parseMeta([json], metaSource([json], name)));
    const list = (json as { chats?: { list?: unknown[] } } | null)?.chats?.list;
    if (Array.isArray(list)) return chooseTelegram(list.filter(isTelegramChat));
    if (json) throw new ImportError("not-an-export");
  }
  if (looksLikeWhatsApp(text)) return one(parseWhatsApp(text, name));
  if (looksLikeMessagesCsv(text)) return choose(parseMessagesCsv(text));
  if (looksLikeKakao(text)) return one(parseKakao(text));
  if (looksLikeLine(text)) return one(parseLine(text));
  if (looksLikeExporterText(text)) return one(parseExporterText(text, name));
  throw new ImportError(text.trim() ? "not-an-export" : "empty");
}

const META_PART = /^(?:.*\/)?(?:inbox|archived_threads|message_requests|filtered_threads|e2ee_cutover|legacy_threads)\/([^/]+)\/message_(\d+)\.(json|html)$/i;

async function openZip(file: File): Promise<Opened> {
  const entries = await readZip(file);

  const chat = entries.find((e) => /(^|\/)_chat\.txt$/i.test(e.name));
  const texts = entries.filter((e) => /\.txt$/i.test(e.name) && !e.name.includes("/"));
  const whatsapp = chat ?? texts.find((e) => /whatsapp/i.test(e.name)) ?? (texts.length === 1 ? texts[0] : undefined);
  // iPhones put every chat in _chat.txt, so the title is in the name of the zip.
  if (whatsapp) return openText(await whatsapp.text(), whatsapp === chat ? file.name : whatsapp.name);

  const threads = new Map<string, ZipEntry[]>();
  let html = false;
  for (const e of entries) {
    const m = META_PART.exec(e.name);
    if (!m) continue;
    if (m[3].toLowerCase() === "html") html = true;
    else threads.set(m[1], [...(threads.get(m[1]) ?? []), e]);
  }
  if (threads.size) return chooseMeta(threads);
  if (html) throw new ImportError("html-export");

  const json = entries.filter((e) => /\.json$/i.test(e.name) && e.size < 400 << 20);
  const result = json.find((e) => /(^|\/)result\.json$/i.test(e.name));
  if (result) return openText(await result.text(), result.name);
  // Encrypted Messenger chats arrive as one JSON file per conversation.
  const found: Conversation[] = [];
  for (const e of json.slice(0, 2000)) {
    const thread = parseJson(await e.text());
    if (!isMetaThread(thread)) continue;
    const parsed = parseMeta([thread], "messenger");
    if (parsed.messages.length) found.push(ready(e.name, parsed, metaPeople(thread)));
  }
  if (found.length) return choose(found.sort((a, b) => b.count - a.count));
  if (entries.some((e) => /\.html?$/i.test(e.name))) throw new ImportError("html-export");
  throw new ImportError("no-chat-in-zip");
}

async function chooseMeta(threads: Map<string, ZipEntry[]>): Promise<Opened> {
  // Reading every thread to count it would take minutes on a big account. File size is a fair guide.
  const bySize = [...threads]
    .map(([id, parts]) => ({ id, parts, size: parts.reduce((n, p) => n + p.size, 0) }))
    .sort((a, b) => b.size - a.size);
  const found: Conversation[] = [];
  for (const { id, parts } of bySize.slice(0, 60)) {
    const json = (await Promise.all(parts.map((p) => p.text().then(parseJson)))).filter(isMetaThread);
    if (!json.length) continue;
    const parsed = parseMeta(json, metaSource(json, parts[0].name));
    if (parsed.messages.length) found.push(ready(id, parsed, metaPeople(json[0])));
  }
  return choose(found.sort((a, b) => b.count - a.count));
}

function metaSource(threads: MetaThread[], path: string): "instagram" | "messenger" {
  if (/instagram/i.test(path)) return "instagram";
  if (/facebook|messenger/i.test(path)) return "messenger";
  const text = JSON.stringify(threads[0]?.messages?.slice(0, 200) ?? []);
  return /instagram\.com|your_instagram/i.test(text) || !/facebook|messenger/i.test(text) ? "instagram" : "messenger";
}

function chooseTelegram(chats: TelegramChat[]): Opened {
  const found = chats
    .filter((c) => c.type !== "saved_messages" && c.type !== "public_channel" && c.type !== "private_channel")
    .map((c, i) => ready(String(c.id ?? i), parseTelegram(c), []))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);
  return choose(found);
}

function ready(id: string, chat: ParsedChat, people: string[]): Conversation {
  const title = chat.title || people.map(fixMojibake).slice(0, 4).join(", ") || "Untitled chat";
  return {
    id,
    title,
    count: chat.messages.length,
    last: chat.messages[chat.messages.length - 1]?.at ?? 0,
    open: async () => ({ ...chat, title }),
  };
}

function choose(conversations: Conversation[]): Opened {
  const long = conversations.filter((c) => c.count >= MIN_MESSAGES);
  if (!long.length) throw new ImportError(conversations.length ? "too-short" : "empty");
  return { type: "choose", conversations: long };
}

function one(chat: ParsedChat): Opened {
  return { type: "chat", chat: checked(chat) };
}

/** Throws if there is not enough in the chat to say anything about. */
export function checked(chat: ParsedChat): ParsedChat {
  if (chat.messages.length === 0) throw new ImportError("empty");
  if (new Set(chat.messages.map((m) => m.from)).size < 2) throw new ImportError("one-person");
  if (chat.messages.length < MIN_MESSAGES) throw new ImportError("too-short");
  return chat;
}
