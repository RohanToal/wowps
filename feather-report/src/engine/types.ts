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
  | "poll"
  | "empty"; // the export has a name and a time for it, and nothing else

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
  notices?: Notice[];
}

/** What the app itself wrote after a message and before the next one: that someone left, or was blocked. */
export type Notice = [at: number, text: string];

export interface ParsedChat {
  source: Source;
  title: string | null;
  messages: RawMessage[];
  /** Set when the export says which side is the uploader (iMessage does). */
  me?: string;
  holes?: Hole[];
  cut?: Cut;
}

/** A stretch between two exports that neither of them covers, from the last message before it to the first one after. */
export type Hole = [from: number, to: number];

/** Why some of the chat may be missing, when there's a sign that it is. */
export type Cut =
  /** The app stops exporting at about this many messages. */
  | { why: "most"; most: number }
  /**
   * The chat is split over several files, and only these are here: their numbers, and when the first and the last
   * message in each were sent. The last file of a chat is never full, so when all of these are, others follow.
   */
  | { why: "part"; here: [number: number, from: number, to: number][]; full: boolean }
  /** It covers one year, which is all that is exported unless you ask for more. */
  | { why: "year" };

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
  notices?: Notice[];
}

export interface Chat {
  kind: ChatKind;
  source: Source;
  title: string;
  people: Person[];
  /** Person id of the uploader. */
  me: number;
  messages: Message[];
  holes?: Hole[];
  cut?: Cut;
}
