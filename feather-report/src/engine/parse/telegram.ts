import type { MessageKind, ParsedChat, RawMessage } from "../types";

type TextPart = string | { type?: string; text?: string };

interface TelegramMessage {
  type?: string;
  date?: string;
  from?: string | null;
  from_id?: string;
  actor?: string;
  action?: string;
  text?: string | TextPart[];
  photo?: unknown;
  file?: unknown;
  media_type?: string;
  duration_seconds?: number;
  discard_reason?: string;
  location_information?: unknown;
  contact_information?: unknown;
  poll?: { question?: string };
}

export interface TelegramChat {
  id?: number;
  name?: string | null;
  type?: string;
  messages?: TelegramMessage[];
}

export function isTelegramChat(json: unknown): json is TelegramChat {
  if (!json || typeof json !== "object") return false;
  const c = json as TelegramChat;
  return Array.isArray(c.messages) && c.messages.some((m) => typeof m.date === "string" && "type" in m);
}

function plain(text: TelegramMessage["text"]): string {
  if (!text) return "";
  if (typeof text === "string") return text;
  return text.map((p) => (typeof p === "string" ? p : (p.text ?? ""))).join("");
}

function kindOf(m: TelegramMessage): MessageKind {
  switch (m.media_type) {
    case "voice_message":
    case "audio_file":
      return "voice";
    case "video_message":
    case "video_file":
      return "video";
    case "animation":
      return "gif";
    case "sticker":
      return "sticker";
  }
  if (m.photo) return "photo";
  if (m.location_information) return "place";
  if (m.contact_information) return "contact";
  if (m.poll) return "poll";
  if (m.file) return "file";
  return "text";
}

export function parseTelegram(chat: TelegramChat): ParsedChat {
  const messages: RawMessage[] = [];
  // Whoever has deleted their account has no name any more. What they wrote is still there.
  const gone = new Map<string, string>();
  const nameless = (id = "") => {
    if (!gone.has(id)) gone.set(id, gone.size ? `Deleted account ${gone.size + 1}` : "Deleted account");
    return gone.get(id)!;
  };
  for (const m of chat.messages ?? []) {
    // "2026-03-02T14:06:00" is already the exporter's local time.
    const at = Date.parse(`${m.date}Z`);
    if (Number.isNaN(at)) continue;
    if (m.type === "service") {
      if (m.action === "phone_call" && m.actor) {
        messages.push({ at, from: m.actor, text: "", kind: m.duration_seconds ? "call" : "missed" });
      }
      continue;
    }
    const from = m.from?.trim() || nameless(m.from_id);
    const kind = kindOf(m);
    const text = kind === "poll" ? (m.poll?.question ?? "") : kind === "sticker" ? "" : plain(m.text).trim();
    if (kind === "text" && !text) continue;
    messages.push({ at, from, text, kind });
  }
  return { source: "telegram", title: chat.name?.trim() || null, messages };
}
