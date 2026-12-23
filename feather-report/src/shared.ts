import type { FollowUpId } from "./engine/followups";
import type { ReportDoc, QuotedMessage } from "./engine/markup";
import type { Order } from "./engine/prompts";
import type { Progress } from "./engine/reading";
import type { Stats } from "./engine/stats";
import type { ChatKind, Cut, Hole, Person, Source } from "./engine/types";
import type { WriterId } from "./engine/writers";

/** What the screens and the server say to each other. */

export interface Features {
  /** False when there is no API key: reports are counted, not written. */
  ai: boolean;
  /** True when the app can send email, so people can sign in and be told when a report is done. */
  mail: boolean;
  /** Days a chat is kept after its last report. */
  keepDays: number;
  /** Hours a chat is kept when no report is ever ordered. */
  keepHoursUnused: number;
  /** True for the single-page preview: chats stay in the browser, and Claude is asked through the reader's own account. */
  local: boolean;
  /** From about how many messages a chat is too long to read in one go, and about how many go into each part. */
  long: { from: number; part: number };
}

export interface NewOrder extends Order {
  /** Other chats to read together with this one. */
  with?: string[];
}

export type ReportStatus = "waiting" | "writing" | "done" | "failed";

export interface Mutter {
  messages: QuotedMessage[];
  note: string;
}

export interface ReportSummary {
  id: string;
  created: number;
  status: ReportStatus;
  writer: WriterId;
  title: string;
  /** Which follow-up it is. Null for a first report. */
  about: FollowUpId | null;
  /** What was asked for, in words. Empty for a first report. */
  asked: string;
  shared: boolean;
}

/** What a report was made from is private: people it was shared with see only what was written. */
export interface ReportView extends ReportSummary {
  mine: boolean;
  kind: ChatKind;
  /** Made from numbers alone. */
  counted: boolean;
  /** Present as soon as there is something to read, and complete once status is "done". */
  doc: ReportDoc | null;
  mutters: Mutter[];
  /** How far the reading has got, while a chat is too long to read in one go. Only for the owner. */
  progress: Progress | null;
  people: string[];
  /** Which of the people is the reader. */
  me: number;
  messageCount: number;
  /** Names of the chats, when more than one was read. */
  chats: string[];
  /** What went wrong, in words for the reader. */
  problem: string | null;
  /** The chats it was written from, the one it was ordered from first. Only for the owner. */
  chatIds: string[];
  /** The messages have been deleted, so no more reports can be written from them. */
  chatGone: boolean;
  /** They said they don't always feel safe. Only for the owner. */
  unsafe: boolean;
}

export interface ChatSummary {
  id: string;
  title: string;
  kind: ChatKind;
  source: Source;
  created: number;
  total: number;
  /** When the messages will be deleted, or null when they already are. */
  expires: number | null;
  reports: ReportSummary[];
}

export interface ChatDetail extends ChatSummary {
  /** Questions earlier reports suggested and nobody has asked yet. */
  ideas: string[];
  /** A report about this chat alone has been finished, so there is something to follow up. */
  reported: boolean;
  /** What earlier writers were told that is still true. The next one hears it too. */
  told: string[];
  people: Person[];
  me: number;
  from: number;
  to: number;
  /** What is known to be missing from it. */
  holes: Hole[];
  cut: Cut | null;
}

export interface ChatNumbers {
  title: string;
  kind: ChatKind;
  people: Person[];
  me: number;
  stats: Stats;
}

export interface Me {
  email: string | null;
  features: Features;
}

export interface ApiError {
  error: { code: string; message: string };
}

/** An error whose message is written for the person using the app. */
export class Problem extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "Problem";
  }
}
