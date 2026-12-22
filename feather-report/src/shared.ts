import type { ReportDoc, QuotedMessage } from "./engine/markup";
import type { Stats } from "./engine/stats";
import type { ChatKind, Person, Source } from "./engine/types";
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
}

export interface Order {
  writer: WriterId;
  language: string;
  question?: string;
  context?: string;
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
  question: string;
  shared: boolean;
}

export interface ReportView extends ReportSummary {
  mine: boolean;
  kind: ChatKind;
  /** Made from numbers alone. */
  counted: boolean;
  /** Present as soon as there is something to read, and complete once status is "done". */
  doc: ReportDoc | null;
  mutters: Mutter[];
  people: string[];
  messageCount: number;
  /** What went wrong, in words for the reader. */
  problem: string | null;
  /** Only for the owner. */
  chatId: string | null;
  /** The chat has been deleted, so no more reports can be written about it. */
  chatGone: boolean;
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
  people: Person[];
  me: number;
  from: number;
  to: number;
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
