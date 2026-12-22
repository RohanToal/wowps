"use client";

import type { ReportDoc } from "../engine/markup";
import { clock, dayOf, longDate } from "../engine/stats";
import type { Chat } from "../engine/types";
import type { WriterId } from "../engine/writers";
import { Bubbles } from "./bits";
import { Letter, listNames } from "./Letter";
import { useNav } from "./nav";
import { Page } from "./Shell";

export interface SampleView {
  slug: string;
  writer: WriterId;
  doc: ReportDoc;
  chat: Chat;
  other: { slug: string; title: string; teaser: string };
}

export function SampleScreen({ slug, writer, doc, chat, other }: SampleView) {
  const { Link } = useNav();
  const last = chat.messages[chat.messages.length - 1].at;
  const days: Chat["messages"][] = [];
  for (const m of chat.messages) {
    const day = days[days.length - 1];
    if (day && dayOf(day[0].at) === dayOf(m.at)) day.push(m);
    else days.push([m]);
  }
  return (
    <Page className="report-page">
      <div className="narrow">
        <p className="asked">A sample. The people and the chat are made up.</p>
        <Letter doc={doc} writer={writer} date={last} byline={`Frank, on ${chat.messages.length} messages between ${listNames(chat.people.map((p) => p.name))}`} />
        <section className="after">
          <h2>Now a real one</h2>
          <p>Bring Frank one of your own chats, or give him this one to see how it works.</p>
          <p className="actions">
            <Link href="/setup" className="btn">
              Show Frank a chat
            </Link>
            <Link href={`/setup?sample=${slug}`} className="btn quiet">
              Try it with this chat
            </Link>
          </p>
          <p>
            <Link href={`/samples/${other.slug}`} className="more">
              The other sample: {other.title}
            </Link>
          </p>
        </section>
        <details className="whole-chat">
          <summary>Read the chat he read</summary>
          {days.map((day) => (
            <div key={day[0].at}>
              <p className="exhibit-day">{longDate(day[0].at)}</p>
              <Bubbles
                said={day.map((m) => ({ who: chat.people[m.who].name, mine: m.who === chat.me, text: m.text, kind: m.kind, time: clock(m.at) }))}
              />
            </div>
          ))}
        </details>
      </div>
    </Page>
  );
}
