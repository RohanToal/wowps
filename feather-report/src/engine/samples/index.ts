import { assemble, type ReportDoc } from "../markup";
import { parseWhatsApp } from "../parse/whatsapp";
import { buildChat, listPeople } from "../people";
import { allAsks, readAnswers, sceneOf, type Answer, type FollowUpId } from "../followups";
import { gather } from "../material";
import type { Chat, ChatKind } from "../types";
import type { WriterId } from "../writers";
import * as nora from "./nora-eli.chat";
import * as quiz from "./quiz.chat";
import { noraMore, quizMore, type SampleFollowUp } from "./more";
import { report as noraReport } from "./nora-eli.report";
import { report as quizReport } from "./quiz.report";

export interface Sample {
  slug: string;
  kind: ChatKind;
  writer: WriterId;
  fileName: string;
  me: string;
  /** The made-up chat, exactly as WhatsApp would export it. */
  file: string;
  report: string;
  /** What the reader asked for after that. */
  more: SampleFollowUp[];
}

function toExport(names: Record<string, string>, text: string): string {
  const out = ["Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them."];
  let day = "";
  for (const line of text.trim().split("\n")) {
    if (line.startsWith("== ")) {
      day = line.slice(3);
      if (out.length === 1) out[0] = `${day}, 09:00 - ${out[0]}`;
      continue;
    }
    const m = /^(\d\d:\d\d) (\w): (\[photo\]\s?)?(.*)$/.exec(line);
    if (!m) throw new Error(`Bad sample line: ${line}`);
    const [, time, who, photo, said] = m;
    const file = `IMG-${day.split("/").reverse().join("")}-WA00${time.slice(3)}.jpg (file attached)`;
    out.push(`${day}, ${time} - ${names[who]}: ${photo ? file : said}`);
    if (photo && said) out.push(said);
  }
  return out.join("\n");
}

export const SAMPLES: Sample[] = [
  {
    slug: "nora-and-eli",
    kind: "love",
    writer: "frank",
    fileName: "WhatsApp Chat with Eli.txt",
    me: "Nora",
    file: toExport(nora.names, nora.chat),
    report: noraReport,
    more: noraMore,
  },
  {
    slug: "quizteama-aguilera",
    kind: "group",
    writer: "frank",
    fileName: "WhatsApp Chat with Quizteama Aguilera.txt",
    me: "Dev",
    file: toExport(quiz.names, quiz.chat),
    report: quizReport,
    more: quizMore,
  },
];

export function sampleChat(sample: Sample): Chat {
  const parsed = parseWhatsApp(sample.file, sample.fileName);
  const people = listPeople(parsed);
  return buildChat(parsed, people, people.find((p) => p.name === sample.me)!, sample.kind);
}

export const findSample = (slug: string) => SAMPLES.find((s) => s.slug === slug);

/** A finished report about a sample chat, exactly as the app would have put it together. */
export function sampleDoc(sample: Sample, about?: FollowUpId): ReportDoc {
  const report = about ? sample.more.find((m) => m.about === about)!.report : sample.report;
  return assemble(report, gather([sampleChat(sample)]));
}

/** One finished report about a sample chat, and the others there are. */
export interface SampleView {
  slug: string;
  writer: WriterId;
  doc: ReportDoc;
  chat: Chat;
  /** What was asked for, and answered first. A first report has neither. */
  about: FollowUpId | null;
  answers: Answer[];
  /** Everything else written about the same chat. */
  rest: { about: FollowUpId | null; writer: WriterId; title: string }[];
  other: { slug: string; title: string };
}

export function sampleView(slug: string, about: string | null = null): SampleView | null {
  const sample = findSample(slug);
  if (!sample) return null;
  const all = [{ about: null, writer: sample.writer }, ...sample.more];
  const wanted = all.find((r) => r.about === about);
  if (!wanted) return null;
  const other = SAMPLES.find((s) => s !== sample)!;
  return {
    slug,
    writer: wanted.writer,
    doc: sampleDoc(sample, wanted.about ?? undefined),
    chat: sampleChat(sample),
    about: wanted.about,
    answers: wanted.about ? sampleAnswers(sample, wanted.about) : [],
    rest: all.filter((r) => r !== wanted).map((r) => ({ about: r.about, writer: r.writer, title: sampleDoc(sample, r.about ?? undefined).title })),
    other: { slug: other.slug, title: sampleDoc(other).title },
  };
}

/** What the front page shows a piece of. */
export function frontSample() {
  const sample = findSample("quizteama-aguilera")!;
  const { people, messages } = sampleChat(sample);
  return { doc: sampleDoc(sample), people: people.map((p) => p.name), messages: messages.length, date: messages[messages.length - 1].at };
}

/** Which follow-ups have a finished one to read. */
export const sampleFollowUps = () => SAMPLES.flatMap((s) => s.more.map(({ about, writer }) => ({ about, writer, slug: s.slug })));

/** What the reader of a sample answered first, read the way real answers are. */
export function sampleAnswers(sample: Sample, about: FollowUpId): Answer[] {
  const chat = sampleChat(sample);
  const { told } = sample.more.find((m) => m.about === about)!;
  return readAnswers(told, allAsks(about, sceneOf(chat, true)), { people: chat.people, me: chat.me, chats: [] });
}
