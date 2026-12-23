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
export function spanOf({ messages = [] }: MetaThread): [from: number, to: number] {
  const times = messages.flatMap((m) => m.timestamp_ms ?? m.timestamp ?? []);
  return [wallClock(times.reduce((a, b) => Math.min(a, b), Infinity)), wallClock(times.reduce((a, b) => Math.max(a, b), 0))];
}

/** One conversation can be split over message_1.json, message_2.json and so on. */
export function parseMeta(parts: MetaThread[], source: Extract<Source, "instagram" | "messenger">): ParsedChat {
  const messages: RawMessage[] = [];
  for (const part of parts) {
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
      messages.push({ at: wallClock(at), from, text, kind });
    }
  }
  messages.sort((a, b) => a.at - b.at);
  const head = parts[0];
  const title = fixMojibake(head?.title ?? head?.threadName ?? "").trim() || null;
  return { source, title, messages: once(messages) };
}

/** Two exports of the same account have a lot in common. Their times are exact, so the same message is easy to tell. */
function once(messages: RawMessage[]): RawMessage[] {
  let start = 0; // where the messages of this very moment begin
  return messages.filter((m, i) => {
    if (m.at !== messages[start].at) start = i;
    for (let k = start; k < i; k++) if (messages[k].from === m.from && messages[k].text === m.text && messages[k].kind === m.kind) return false;
    return true;
  });
}

export function metaPeople(thread: MetaThread): string[] {
  return (thread.participants ?? [])
    .map((p) => fixMojibake(typeof p === "string" ? p : (p.name ?? "")).trim())
    .filter(Boolean);
}
