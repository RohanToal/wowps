export type ImportProblem =
  | "unreadable"
  | "empty"
  | "too-short"
  | "too-long"
  | "one-person"
  | "html-export"
  | "no-chat-in-zip"
  | "not-an-export"
  | "too-old-browser";

const COPY: Record<ImportProblem, string> = {
  unreadable: "That file wouldn't open. Try exporting the chat again and picking the new file.",
  empty: "There are no messages in that file. Check you exported the conversation itself.",
  "too-short": "That chat is too short for a report. Frank needs at least 30 messages.",
  "too-long": "That's more than Frank can take in one go: over a million messages, or a file over 500 MB. Export a shorter stretch of time.",
  "one-person": "Only one person speaks in that file. Frank needs at least two.",
  "html-export":
    "That export is in HTML. Ask Instagram or Messenger for it again and choose JSON as the format.",
  "no-chat-in-zip":
    "There is no chat in that zip. Pick the file your chat app exported, without unpacking or renaming anything inside it.",
  "not-an-export":
    "That isn't a chat export. Screenshots, PDFs and phone backups don't work. Frank needs the file your chat app exports.",
  "too-old-browser":
    "This browser is too old to open zip files. Update it, or unzip the file first and pick the .txt inside.",
};

/** A problem the person can do something about. The message is written for them. */
export class ImportError extends Error {
  constructor(readonly code: ImportProblem) {
    super(COPY[code]);
    this.name = "ImportError";
  }
}
