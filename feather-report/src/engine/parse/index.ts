import { holesLeft, joinUp } from "../join";
import type { Hole, ParsedChat, RawMessage } from "../types";
import { MOST_MESSAGES } from "../wire";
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
import { fixMojibake, isMetaThread, metaPeople, parseMeta, spanOf, type MetaThread } from "./meta";
import { isSqlite } from "./sqlite";
import { isTelegramChat, parseTelegram, type TelegramChat } from "./telegram";
import { looksLikeWhatsApp, parseWhatsApp, titleFromFileName } from "./whatsapp";
import { readZip, type ZipEntry } from "./zip";

export { ImportError } from "./errors";
export type { Conversation } from "./imessage";

export const MIN_MESSAGES = 30;
/** A browser can't hold a longer text than this. */
const MOST_TEXT = 500_000_000;
/** Longer messages are cut into several, so that each fits in a request. */
const LONGEST = 30_000;
const DAY = 86_400_000;

/** A folder somebody dropped here: an export that has been unpacked already, by them or by their browser. */
export interface Folder {
  name: string;
  files: { path: string; file: File }[];
}

/** An export holds one chat, or a whole account's worth to choose from. */
export type Opened = ({ type: "chat"; chat: ParsedChat } | { type: "choose"; conversations: Conversation[] }) & {
  /** Files that were picked as well, with no chat in them that could be read. */
  leftOut: string[];
};

/** What has turned up in the files so far. */
interface Found {
  chats: ParsedChat[];
  /** From files with many conversations in them. */
  conversations: Conversation[];
  /** Instagram and Messenger put a long conversation in several files, and a big account in several zips. */
  threads: Map<string, ThreadPart[]>;
  /** The same, picked one by one. */
  loose: { name: string; thread: MetaThread }[];
}

interface ThreadPart {
  number: number;
  entry: ZipEntry;
}

/** What can sit next to a chat without being one: photos that Android hands over with it, and what a database keeps on the side. */
const NO_CHAT = /-(wal|shm)$|\.(jpe?g|png|webp|gif|heic|mp4|mov|3gp|opus|m4a|mp3|ogg|aac|vcf|pdf)$/i;

/**
 * Reads everything that was picked, and puts together what belongs together. `least` is how many messages
 * make a chat. When it's only to be added to another one, a single message will do.
 */
export async function openExport(picked: (File | Folder)[], least = MIN_MESSAGES): Promise<Opened> {
  const folders = picked.filter((p) => "files" in p);
  const inside = folders.flatMap((f) => f.files.filter(({ path }) => /\.(zip|db)$|-wal$/i.test(path)).map(({ file }) => file));
  const files = [...picked.filter((p): p is File => !("files" in p)), ...inside];
  if (picked.length === 0) throw new ImportError("empty");
  const wal = files.find((f) => /-wal$/i.test(f.name));
  const main = files.filter((f) => !NO_CHAT.test(f.name));

  const found: Found = { chats: [], conversations: [], threads: new Map(), loose: [] };
  const problems: { file: string; error: ImportError }[] = [];
  const attempt = async (file: string, look: () => Promise<void> | void) => {
    try {
      await look();
    } catch (e) {
      // A file that has moved, or that sits on a server that has gone away, can't be read at all.
      problems.push({ file, error: e instanceof ImportError ? e : new ImportError("unreadable") });
    }
  };
  for (const file of main) await attempt(file.name, () => look(file, wal, found));
  for (const { name, files } of folders) {
    const entries = files.filter(({ path }) => !NO_CHAT.test(path) && !/\.(zip|db)$/i.test(path));
    if (entries.length || !inside.length) {
      await attempt(name, () => lookInFolder(name, entries.map(({ path, file }) => ({ name: path, size: file.size, text: () => file.text() })), found));
    }
  }
  const chats = joinUp([...found.chats, ...looseThreads(found.loose)]);
  const conversations = [...found.conversations, ...(await listThreads(found.threads, least))];
  if (!chats.length && !conversations.length) throw problems[0]?.error ?? new ImportError(found.threads.size ? "too-short" : "not-an-export");

  const leftOut = problems.map((p) => p.file);
  if (chats.length === 1 && !conversations.length) return { type: "chat", chat: checked(chats[0], least), leftOut };
  const all = [...conversations, ...chats.map((c, i) => ready(`chat ${i}`, c, []))];
  const long = all.filter((c) => c.count >= least).sort((a, b) => b.count - a.count);
  if (!long.length) throw new ImportError("too-short");
  return { type: "choose", conversations: long, leftOut };
}

async function look(file: File, wal: File | undefined, found: Found): Promise<void> {
  if (file.size === 0) throw new ImportError("empty");
  if (await isSqlite(file)) found.conversations.push(...(await openMessagesDb(file, wal)));
  else if (await isZip(file)) await lookInFolder(file.name, await readZip(file), found);
  else lookInText(await textOf(file), file.name, found);
}

async function isZip(file: Blob): Promise<boolean> {
  const magic = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return magic[0] === 0x50 && magic[1] === 0x4b;
}

async function textOf(file: { size: number; text(): Promise<string> }): Promise<string> {
  if (file.size > MOST_TEXT) throw new ImportError("too-long");
  return file.text();
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function lookInText(text: string, name: string, { chats, conversations, loose }: Found): void {
  const start = text.slice(0, 600).trimStart();
  if (/^(<!doctype html|<html)/i.test(start)) throw new ImportError("html-export");

  if (/^\ufeff?[[{]/.test(start) && !/^\[\d/.test(start)) {
    const json = parseJson(text.replace(/^\ufeff/, ""));
    const list = (json as { chats?: { list?: unknown[] } } | null)?.chats?.list;
    if (isTelegramChat(json)) return void chats.push(parseTelegram(json));
    if (isMetaThread(json)) return void loose.push({ name, thread: json });
    if (Array.isArray(list)) return void conversations.push(...listTelegram(list.filter(isTelegramChat)));
    if (json) throw new ImportError("not-an-export");
  }
  if (looksLikeWhatsApp(text)) chats.push(parseWhatsApp(text, name));
  else if (looksLikeMessagesCsv(text)) conversations.push(...parseMessagesCsv(text));
  else if (looksLikeKakao(text)) chats.push(parseKakao(text));
  else if (looksLikeLine(text)) chats.push(parseLine(text));
  else if (looksLikeExporterText(text)) chats.push(parseExporterText(text, name));
  else throw new ImportError(text.trim() ? "not-an-export" : "empty");
}

const META_PART = /^(?:.*\/)?(?:inbox|archived_threads|message_requests|filtered_threads|e2ee_cutover|legacy_threads)\/([^/]+)\/message_(\d+)\.(json|html)$/i;
const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** A zip, or what came out of one. */
async function lookInFolder(folder: string, entries: ZipEntry[], found: Found): Promise<void> {
  let html = false;
  let any = false;
  for (const entry of entries) {
    const [, id, number, type] = META_PART.exec(entry.name) ?? [];
    if (!id) continue;
    if (type.toLowerCase() === "html") html = true;
    else {
      any = true;
      if (!found.threads.has(id)) found.threads.set(id, []);
      found.threads.get(id)!.push({ number: Number(number), entry });
    }
  }
  if (any) return;
  if (html) throw new ImportError("html-export");

  // iPhones call every chat _chat.txt, so its name is that of the zip, or of the folder it's in.
  const iphone = entries.filter((e) => baseName(e.name).toLowerCase() === "_chat.txt");
  // With media, a text file somebody sent is in there too.
  const named = entries.filter((e) => /\.txt$/i.test(e.name) && titleFromFileName(baseName(e.name)));
  const likely = iphone.length ? iphone : named.length ? named : entries.filter((e) => /\.(txt|csv|json)$/i.test(e.name)).sort((a, b) => b.size - a.size);
  let seen = 0;
  for (const entry of likely) {
    // There are zips with thousands of files that have nothing to do with chats.
    if (!any && ++seen > 300) break;
    const parent = entry.name.split("/").slice(-2, -1)[0];
    try {
      lookInText(await textOf(entry), iphone.length ? (parent ?? folder) : baseName(entry.name), found);
      any = true;
    } catch (e) {
      if (!(e instanceof ImportError) || e.code === "too-old-browser" || e.code === "too-long") throw e;
    }
  }
  if (any) return;
  throw new ImportError(entries.some((e) => /\.html?$/i.test(e.name)) ? "html-export" : "no-chat-in-zip");
}

/** Instagram and Messenger start another file after this many messages. The first file holds the latest. */
const PER_FILE = 10_000;

/** Without being told otherwise, Instagram and Facebook export the last year and nothing before it. */
const coversOneYear = (from: number, to: number) => Math.abs(to - from - 361 * DAY) <= 11 * DAY;

/** Puts the files of one conversation together, and notices when they aren't all there. */
function assembled(files: { number: number; thread: MetaThread }[], path: string): ParsedChat {
  const parts = [...files].sort((a, b) => a.number - b.number);
  const threads = parts.map((p) => p.thread);
  const chat = parseMeta(threads, metaSource(threads, path));

  const numbers = new Set(parts.map((p) => p.number));
  const last = parts[parts.length - 1];
  let missing = 1;
  while (numbers.has(missing)) missing++;
  if (missing > last.number && (last.thread.messages?.length ?? 0) < PER_FILE) return chat;

  const holes = parts.flatMap(({ number, thread }, i): Hole[] => {
    const newer = parts[i - 1];
    return newer && number > newer.number + 1 ? [[spanOf(thread)[1], spanOf(newer.thread)[0]]] : [];
  });
  return { ...chat, holes: holesLeft(holes, chat.messages, 0), cut: { why: "part", file: `message_${missing}.json` } };
}

function looseThreads(files: Found["loose"]): ParsedChat[] {
  const threads = new Map<string, Found["loose"]>();
  for (const file of files) {
    const id = file.thread.thread_path ?? file.thread.title ?? file.thread.threadName ?? "";
    threads.set(id, [...(threads.get(id) ?? []), file]);
  }
  return [...threads.values()].map((parts) => {
    const numbered = parts.map(({ name, thread }) => ({ number: Number(/message_(\d+)/i.exec(name)?.[1]), thread }));
    if (numbered.some((p) => !p.number)) {
      // The encrypted chats come in one file each, named after the people.
      const all = parts.map((p) => p.thread);
      return parseMeta(all, metaSource(all, parts[0].name));
    }
    const chat = assembled(numbered, parts[0].name);
    const { cut, messages } = chat;
    return !cut && messages.length && coversOneYear(messages[0].at, messages[messages.length - 1].at) ? { ...chat, cut: { why: "year" } } : chat;
  });
}

/** Everything in an account's export. Each one is read once to count it, and again when it's picked, or a big account wouldn't fit in memory. */
async function listThreads(threads: Found["threads"], least: number): Promise<Conversation[]> {
  let year = false;
  const open = async (parts: ThreadPart[]): Promise<{ chat: ParsedChat; people: string[] } | null> => {
    const read = await Promise.all(parts.map(async ({ number, entry }) => ({ number, thread: parseJson(await textOf(entry)) })));
    const good = read.filter((p): p is { number: number; thread: MetaThread } => isMetaThread(p.thread));
    if (!good.length) return null;
    const chat = assembled(good, parts[0].entry.name);
    return { chat: { ...chat, ...(year && !chat.cut && { cut: { why: "year" } }) }, people: metaPeople(good[0].thread) };
  };

  const found: Conversation[] = [];
  // The shortest messages there are take about sixty bytes each. Below that it can't be long enough.
  const queue = [...threads].filter(([, parts]) => parts.reduce((n, p) => n + p.entry.size, 0) > least * 50);
  let earliest = Infinity;
  let latest = 0;
  const worker = async () => {
    for (let next = queue.pop(); next; next = queue.pop()) {
      const [id, parts] = next;
      const thread = await open(parts);
      if (!thread?.chat.messages.length) continue;
      const { title, count, last } = ready(id, thread.chat, thread.people);
      earliest = Math.min(earliest, thread.chat.messages[0].at);
      latest = Math.max(latest, last);
      found.push({ id, title, count, last, open: async () => ({ ...(await open(parts))!.chat, title }) });
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  year = coversOneYear(earliest, latest);
  return found;
}

function metaSource(threads: MetaThread[], path: string): "instagram" | "messenger" {
  if (/instagram/i.test(path)) return "instagram";
  if (/facebook|messenger/i.test(path)) return "messenger";
  // The encrypted chats have a shape of their own, and only Messenger exports those.
  if (threads[0]?.threadName) return "messenger";
  const text = JSON.stringify(threads[0]?.messages?.slice(0, 200) ?? []);
  return /instagram\.com|your_instagram/i.test(text) || !/facebook|messenger/i.test(text) ? "instagram" : "messenger";
}

const listTelegram = (chats: TelegramChat[]): Conversation[] =>
  chats
    .filter((c) => c.type !== "saved_messages" && c.type !== "public_channel" && c.type !== "private_channel")
    .map((c, i) => ready(String(c.id ?? i), parseTelegram(c), []))
    .filter((c) => c.count > 0);

function ready(id: string, chat: ParsedChat, people: string[]): Conversation {
  const names = people.length ? people.map(fixMojibake) : [...new Set(chat.messages.map((m) => m.from))];
  const title = chat.title || names.slice(0, 4).join(", ") || "Untitled chat";
  return {
    id,
    title,
    count: chat.messages.length,
    last: chat.messages[chat.messages.length - 1]?.at ?? 0,
    open: async () => ({ ...chat, title }),
  };
}

/** Throws if there is not enough in the chat to say anything about, or too much to carry. */
export function checked(chat: ParsedChat, least = MIN_MESSAGES): ParsedChat {
  if (chat.messages.length === 0) throw new ImportError("empty");
  if (least > 1 && new Set(chat.messages.map((m) => m.from)).size < 2) throw new ImportError("one-person");
  if (chat.messages.length < least) throw new ImportError("too-short");
  const messages = chat.messages.some((m) => m.text.length > LONGEST) ? chat.messages.flatMap(inPieces) : chat.messages;
  if (messages.length > MOST_MESSAGES) throw new ImportError("too-long");
  return { ...chat, messages };
}

/** Whoever pastes a whole book into a chat gets it back as several messages in a row. */
function inPieces(m: RawMessage): RawMessage[] {
  const pieces: RawMessage[] = [];
  let rest = m.text;
  while (rest.length > LONGEST) {
    const space = Math.max(rest.lastIndexOf(" ", LONGEST), rest.lastIndexOf("\n", LONGEST));
    let end = space > LONGEST / 2 ? space : LONGEST;
    // Never through the middle of an emoji.
    if (/[\ud800-\udbff]/.test(rest[end - 1])) end--;
    pieces.push({ ...m, kind: pieces.length ? "text" : m.kind, text: rest.slice(0, end) });
    rest = rest.slice(end).trimStart();
  }
  return rest ? [...pieces, { ...m, kind: pieces.length ? "text" : m.kind, text: rest }] : pieces;
}
