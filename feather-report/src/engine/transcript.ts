import { startsEarlier } from "./files";
import { clock, dayOf, holeBefore, longDate, shortDate } from "./stats";
import type { Chat, Message, MessageKind, Notice } from "./types";

/** How messages look to a writer. Nothing in here ever leaves one out or cuts one short. */

const STAND_IN: Record<MessageKind, string> = {
  text: "",
  photo: "[photo]",
  video: "[video]",
  voice: "[voice note]",
  sticker: "[sticker]",
  gif: "[GIF]",
  file: "[file]",
  media: "[photo or video]",
  call: "[call]",
  missed: "[missed call]",
  deleted: "[deleted message]",
  place: "[location]",
  contact: "[contact]",
  poll: "[poll]",
  empty: "[empty in the export]",
};

export const sayMessage = (m: Pick<Message, "text" | "kind">): string => [STAND_IN[m.kind], m.text].filter(Boolean).join(" ");

/** Some messages in a row: the position of the first, and one past the last. */
export type Span = [from: number, to: number];

/** What the app wrote after a message. */
const sayNotice = ([at, text]: Notice, m: Message): string =>
  `-- ${dayOf(at) === dayOf(m.at) ? "" : `${shortDate(at)} `}${clock(at)} ${text.replace(/\n+/g, " / ")}\n`;

/** One message with its number, under a heading when a new day starts. `first` is where the numbering starts. */
export function line(chat: Chat, i: number, before: Message | undefined, first = 0): string {
  const m = chat.messages[i];
  const hole = (i ? before && holeBefore(chat, i) : startsEarlier(chat.cut)) ? `[${i ? "" : "older "}messages ${i ? "are" : "may be"} missing here]\n` : "";
  const day = before && dayOf(before.at) === dayOf(m.at) ? "" : `${hole}== ${longDate(m.at)}\n`;
  // The time is left out when little of it has passed. It adds up over ten thousand messages.
  const time = before && m.at - before.at < 3 * 60_000 ? "" : `${clock(m.at)} `;
  return `${day}#${first + i + 1} ${time}${chat.people[m.who].name}: ${sayMessage(m).replace(/\n+/g, " / ")}\n${(m.notices ?? []).map((n) => sayNotice(n, m)).join("")}`;
}

/** Messages word for word: all of them, or only the given spans with a mark where others lie between. */
export function transcript(chat: Chat, spans: Span[] = [[0, chat.messages.length]], first = 0): string {
  let text = "";
  let end = 0;
  for (const [from, to] of spans) {
    if (from > end) text += "[…]\n";
    for (let i = from; i < to; i++) text += line(chat, i, i > from ? chat.messages[i - 1] : undefined, first);
    end = to;
  }
  return end < chat.messages.length ? `${text}[…]\n` : text;
}

const encoder = new TextEncoder();

/** The size of a text in bytes, as it travels. */
export const bytesIn = (text: string): number => encoder.encode(text).length;

/**
 * About how many tokens a text takes, rounded up on purpose. A chat needs far more of them than prose
 * of the same length: every line has a number, a name and a few short words, and then there are emoji.
 */
export function tokensIn(text: string): number {
  let tokens = 0;
  let letters = 0;
  let digits = 0;
  let before = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    const letter = (c > 96 && c < 123) || (c > 64 && c < 91) || (c > 191 && c < 0x250);
    const digit = c > 47 && c < 58;
    if (letter) tokens += letters % 5 ? 0 : 1;
    else if (digit) tokens += digits % 3 ? 0 : 1;
    else if (c !== 32) tokens += c > 0x24f ? 0.8 : c === before ? 0.4 : 1;
    letters = letter ? letters + 1 : 0;
    digits = digit ? digits + 1 : 0;
    before = c;
  }
  return Math.ceil(tokens * 1.25);
}

/** About how many tokens all of a chat takes. */
export const chatTokens = (chat: Chat): number =>
  chat.messages.reduce((sum, _, i) => sum + tokensIn(line(chat, i, chat.messages[i - 1])), 0);
