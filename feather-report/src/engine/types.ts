/** Everything in src/engine is plain TypeScript: it runs in the browser, on the server and in tests. */

export type ChatKind = "love" | "group" | "friend" | "family" | "work" | "other";

export type Source =
  | "whatsapp"
  | "imessage"
  | "instagram"
  | "messenger"
  | "telegram"
  | "line"
  | "kakaotalk";

export type MessageKind =
  | "text"
  | "photo"
  | "video"
  | "voice"
  | "sticker"
  | "gif"
  | "file"
  | "media" // something was sent, the export does not say what
  | "call"
  | "missed"
  | "deleted"
  | "place"
  | "contact"
  | "poll";

/**
 * Times are "wall clock" milliseconds: the time shown on the phone, stored as if it were UTC.
 * Chat exports rarely carry a time zone, and the hour on the clock is what matters here
 * (a 3am message is a 3am message). Always read them back with the UTC getters.
 */
export interface RawMessage {
  at: number;
  from: string;
  text: string;
  kind: MessageKind;
}

export interface ParsedChat {
  source: Source;
  title: string | null;
  messages: RawMessage[];
  /** Set when the export says which side is the uploader (iMessage does). */
  me?: string;
}

export interface Person {
  id: number;
  name: string;
  /** Names or numbers this person had in the export, after merging duplicates. */
  aliases: string[];
}

export interface Message {
  at: number;
  who: number;
  text: string;
  kind: MessageKind;
}

export interface Chat {
  kind: ChatKind;
  source: Source;
  title: string;
  people: Person[];
  /** Person id of the uploader. */
  me: number;
  messages: Message[];
}
