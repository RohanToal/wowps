import type { MessageKind, ParsedChat, RawMessage, Source } from "../types";
import { wallClock } from "./dates";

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

/** Lines the app writes in people's names: "Liked a message", "Ana sent an attachment." */
const APP_LINE =
  /^(liked a message|reacted .{1,12} to your message|you (sent|shared) an? |.{1,60} (sent an attachment|shared a (story|post|reel)|sent a (photo|video|voice message|sticker|GIF))\.?$|.{1,60} (changed|set|named|added|removed|left|joined|started|missed) (the|your|you|a|an) )/i;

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
      if (APP_LINE.test(text)) {
        if (/^(liked a message|reacted)/i.test(text)) continue;
        if (kind === "text" && !m.share) continue;
        text = "";
      }
      if (kind === "text" && m.share) {
        text = [text, fixMojibake(m.share.link ?? "")].filter(Boolean).join(" ");
        if (!text) kind = "media";
      }
      if (kind === "call" || kind === "missed" || kind === "deleted") text = "";
      if (kind === "text" && !text) continue;
      found.push({ at: wallClock(at), from, text, kind, exact: at, file });
    }
  });
  found.sort((a, b) => a.at - b.at || a.exact - b.exact);
  const head = parts[0];
  const title = fixMojibake(head?.title ?? head?.threadName ?? "").trim() || null;
  return { source, title, messages: once(found).map(({ at, from, text, kind }) => ({ at, from, text, kind })) };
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
