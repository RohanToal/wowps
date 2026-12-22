import { assemble, type ReportDoc } from "../markup";
import { parseWhatsApp } from "../parse/whatsapp";
import { buildChat, listPeople } from "../people";
import { facts, measure } from "../stats";
import type { Chat, ChatKind } from "../types";
import type { WriterId } from "../writers";
import * as nora from "./nora-eli.chat";
import * as quiz from "./quiz.chat";
import { report as noraReport } from "./nora-eli.report";
import { report as quizReport } from "./quiz.report";

export interface Sample {
  slug: string;
  kind: ChatKind;
  writer: WriterId;
  /** Shown on cards that lead to it. */
  teaser: string;
  fileName: string;
  me: string;
  /** The made-up chat, exactly as WhatsApp would export it. */
  file: string;
  report: string;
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
    teaser: "Fifteen months, one shelf, a lot of dogs.",
    fileName: "WhatsApp Chat with Eli.txt",
    me: "Nora",
    file: toExport(nora.names, nora.chat),
    report: noraReport,
  },
  {
    slug: "quizteama-aguilera",
    kind: "group",
    writer: "frank",
    teaser: "Five people, one point behind.",
    fileName: "WhatsApp Chat with Quizteama Aguilera.txt",
    me: "Dev",
    file: toExport(quiz.names, quiz.chat),
    report: quizReport,
  },
];

export function sampleChat(sample: Sample): Chat {
  const parsed = parseWhatsApp(sample.file, sample.fileName);
  const people = listPeople(parsed);
  return buildChat(parsed, people, people.find((p) => p.name === sample.me)!, sample.kind);
}

export const findSample = (slug: string) => SAMPLES.find((s) => s.slug === slug);

/** The finished report about a sample chat, exactly as the app would have put it together. */
export function sampleDoc(sample: Sample): ReportDoc {
  const chat = sampleChat(sample);
  const stats = measure(chat);
  return assemble(sample.report, { chat, stats, facts: facts(chat, stats) });
}
