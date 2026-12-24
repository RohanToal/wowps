import type { Notice, RawMessage } from "../types";

const LONGEST = 500;

/**
 * Takes the lines of an export in the order they came, and hangs what the app wrote on the message before it.
 * What comes before the first message goes to that one.
 */
export function withNotices(lines: (RawMessage | Notice)[]): RawMessage[] {
  const messages: RawMessage[] = [];
  const early: Notice[] = [];
  for (const line of lines) {
    if (!Array.isArray(line)) {
      messages.push(line);
      continue;
    }
    const notice: Notice = [line[0], line[1].trim().slice(0, LONGEST)];
    if (!notice[1]) continue;
    const last = messages[messages.length - 1];
    if (last) (last.notices ??= []).push(notice);
    else early.push(notice);
  }
  if (early.length && messages.length) messages[0].notices = [...early, ...(messages[0].notices ?? [])];
  return messages;
}
