"use client";

import { askedFor, FOLLOW_UPS, sayAnswer, sceneOf, type FollowUpId } from "../engine/followups";
import type { SampleView } from "../engine/samples";
import { clock, dayOf, longDate } from "../engine/stats";
import type { Chat } from "../engine/types";
import { WRITERS } from "../engine/writers";
import { Bubbles, Stamp } from "./bits";
import { Letter, listNames } from "./Letter";
import { useNav } from "./nav";
import { Page } from "./Shell";

export const sampleHref = (slug: string, about: FollowUpId | null) => `/samples/${slug}${about ? `/${about}` : ""}`;

export function SampleScreen({ slug, writer, doc, chat, about, answers, rest, other }: SampleView) {
  const { Link } = useNav();
  const last = chat.messages[chat.messages.length - 1].at;
  const names = listNames(chat.people.map((p) => p.name));
  const reader = chat.people[chat.me].name;
  const scene = sceneOf(chat, true);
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
        {about && (
          <section className="recap told-first">
            <h2>
              {reader} asked {WRITERS[writer].name} for “{askedFor({ about, answers }, scene)}”
            </h2>
            <p>These are the questions {reader} answered before it was written.</p>
            <dl>
              {answers.map((a) => (
                <div key={a.ask}>
                  <dt>{a.question}</dt>
                  <dd>{sayAnswer(a)}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        <Letter doc={doc} writer={writer} date={last} byline={`${WRITERS[writer].name}, on ${chat.messages.length} messages between ${names}`} />
        <section className="after">
          <h2>{about ? "More about the same chat" : `Then ${reader} asked for more`}</h2>
          <ul className="catalogue">
            {rest.map((r) => (
              <li key={r.about}>
                <Link href={sampleHref(slug, r.about)}>
                  <Stamp bird={r.about ? FOLLOW_UPS[r.about].bird : WRITERS[r.writer].bird} size={68} />
                  <span>
                    <b>{r.title}</b>
                    <span>
                      {r.about ? askedFor({ about: r.about, answers: [] }, scene) : "The first report"}, by {WRITERS[r.writer].name}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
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
            <Link href={sampleHref(other.slug, null)} className="more">
              The other sample chat: {other.title}
            </Link>
          </p>
        </section>
        <details className="whole-chat">
          <summary>Read the whole chat</summary>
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
