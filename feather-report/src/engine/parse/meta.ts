import type { MessageKind, Notice, ParsedChat, RawMessage, Source } from "../types";
import { wallClock } from "./dates";
import { withNotices } from "./notices";

/**
 * Instagram and Messenger export JSON where every byte of UTF-8 became its own character,
 * so "é" arrives as "Ã©" and emoji as soup. Put the bytes back together.
 */
export function fixMojibake(s: string): string {
  if (!/[\u0080-\u00ff]/.test(s)) return s;
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c > 0xff) return s; // already proper text
    bytes[i] = c;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return s;
  }
}

interface MetaMessage {
  sender_name?: string;
  timestamp_ms?: number;
  content?: string;
  photos?: unknown[];
  videos?: unknown[];
  audio_files?: unknown[];
  gifs?: unknown[];
  files?: unknown[];
  sticker?: unknown;
  share?: { link?: string; share_text?: string };
  call_duration?: number;
  is_unsent?: boolean;
  // End-to-end encrypted Messenger chats use a different shape.
  senderName?: string;
  timestamp?: number;
  text?: string;
  type?: string;
  isUnsent?: boolean;
  media?: { uri?: string }[];
}

export interface MetaThread {
  participants?: ({ name?: string } | string)[];
  title?: string;
  threadName?: string;
  thread_path?: string;
  messages?: MetaMessage[];
}

export function isMetaThread(json: unknown): json is MetaThread {
  if (!json || typeof json !== "object") return false;
  const t = json as MetaThread;
  return (
    Array.isArray(t.messages) &&
    (Array.isArray(t.participants) || t.messages.some((m) => m.sender_name || m.senderName))
  );
}

/** The app writes lines of its own in people's names. "Ana sent an attachment." stands for something that was sent… */
const SENT = /^(sent|shared) an? (attachment|story|post|reel|photo|video|voice message|sticker|GIF|link|(live )?location)\.?$/i;
/** …"Ana named the group Quiz." and "Liked a message" are about the chat. */
const HAPPENED =
  /^((changed|set) (the (chat )?theme|the group photo|the emoji|the quick reaction|the nickname|your nickname)|cleared the nickname|named the group|removed the group name|(added|removed) .{1,80} (to|from) the group|(left|joined|created) the (group|(video |audio )?(call|chat))|(started|missed) (an?|your) (video |voice |audio |group )?(call|chat)|pinned a message|turned (on|off) )/i;
const REACTED = /^(Liked a message|Reacted .{1,12} to your message)\.?$/;

/** The rest of a line that begins with the name of whoever sent it, or with "You". What people write hardly ever does. */
function afterName(text: string, from: string): string {
  const name = ["You", from, from.split(/\s/)[0]].find((n) => text.startsWith(`${n} `));
  return name ? text.slice(name.length + 1) : "";
}

function kindOf(m: MetaMessage): MessageKind {
  if (m.is_unsent || m.isUnsent) return "deleted";
  if (m.sticker) return "sticker";
  if (m.photos?.length) return "photo";
  if (m.videos?.length) return "video";
  if (m.audio_files?.length) return "voice";
  if (m.gifs?.length) return "gif";
  if (m.files?.length) return "file";
  if (m.call_duration !== undefined) return m.call_duration > 0 ? "call" : "missed";
  if (m.media?.length) {
    const uri = m.media[0].uri ?? "";
    if (/\.(jpe?g|png|webp|heic)/i.test(uri)) return "photo";
    if (/\.(mp4|mov)/i.test(uri)) return "video";
    if (/\.(m4a|mp3|aac|ogg|wav)/i.test(uri)) return "voice";
    return "media";
  }
  return "text";
}

/** When the first and the last message of a file were sent. */
export function spanOf({ messages = [] }: MetaThread): [from: number, to: number] | null {
  const times = messages.flatMap((m) => m.timestamp_ms ?? m.timestamp ?? []).filter((t) => t > 0);
  return times.length ? [wallClock(times.reduce((a, b) => Math.min(a, b))), wallClock(times.reduce((a, b) => Math.max(a, b)))] : null;
}

interface Found extends RawMessage {
  /** To the millisecond. */
  exact: number;
  file: number;
  /** Not a message, but something the app wrote. */
  notice: boolean;
}

/** One conversation can be split over message_1.json, message_2.json and so on. */
export function parseMeta(parts: MetaThread[], source: Extract<Source, "instagram" | "messenger">): ParsedChat {
  const found: Found[] = [];
  parts.forEach((part, file) => {
    for (const m of part.messages ?? []) {
      const from = fixMojibake(m.sender_name ?? m.senderName ?? "").trim();
      const at = m.timestamp_ms ?? m.timestamp;
      if (!from || !at) continue;
      let kind = kindOf(m);
      let text = fixMojibake(m.content ?? m.text ?? "").trim();
      const said = afterName(text, from);
      const notice = kind === "text" && !m.share && (REACTED.test(text) || HAPPENED.test(said));
      if (SENT.test(said)) {
        text = "";
        if (kind === "text" && !m.share) kind = "media";
      }
      if (kind === "text" && m.share) {
        text = [text, fixMojibake(m.share.link ?? "")].filter(Boolean).join(" ");
        if (!text) kind = "media";
      }
      if (kind === "call" || kind === "missed" || kind === "deleted") text = "";
      if (kind === "text" && !text) kind = "empty";
      found.push({ at: wallClock(at), from, text, kind, exact: at, file, notice });
    }
  });
  found.sort((a, b) => a.at - b.at || a.exact - b.exact);
  const head = parts[0];
  const title = fixMojibake(head?.title ?? head?.threadName ?? "").trim() || null;
  const lines = once(found).map(({ at, from, text, kind, notice }): RawMessage | Notice =>
    notice ? [at, REACTED.test(text) ? `${from}: ${text}` : text] : { at, from, text, kind },
  );
  return { source, title, messages: withNotices(lines) };
}

/**
 * Two exports of the same account have a lot in common. Their times are exact, so a message that is in
 * both is easy to tell. When the same words are twice in one file, they were sent twice.
 */
function once(found: Found[]): Found[] {
  let start = 0; // where the messages of this very moment begin
  return found.filter((m, i) => {
    if (m.exact !== found[start].exact) start = i;
    for (let k = start; k < i; k++) {
      const other = found[k];
      if (other.file !== m.file && other.from === m.from && other.text === m.text && other.kind === m.kind) return false;
    }
    return true;
  });
}

export function metaPeople(thread: MetaThread): string[] {
  return (thread.participants ?? [])
    .map((p) => fixMojibake(typeof p === "string" ? p : (p.name ?? "")).trim())
    .filter(Boolean);
}
