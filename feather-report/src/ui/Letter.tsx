import type { ReactNode } from "react";
import { BRAND } from "../brand";
import type { Block, QuotedMessage, ReportDoc } from "../engine/markup";
import { clock, dayOf, longDate, shortDate } from "../engine/stats";
import { WRITERS, type WriterId } from "../engine/writers";
import { Bird } from "./Bird";
import { Bubbles, Hand, Postmark, Stamp, WithHelpline } from "./bits";
import { ChartView } from "./charts";
import { Draft } from "./Draft";

type Run = Exclude<Block, { type: "card" | "stat" }> | { type: "cast"; cards: Extract<Block, { type: "card" }>[] } | { type: "stats"; stats: Extract<Block, { type: "stat" }>[] };

/** Cards and big numbers that come one after another are shown side by side. */
function group(blocks: Block[]): Run[] {
  const out: Run[] = [];
  for (const b of blocks) {
    const last = out[out.length - 1];
    if (b.type === "card") {
      if (last?.type === "cast") last.cards.push(b);
      else out.push({ type: "cast", cards: [b] });
    } else if (b.type === "stat") {
      if (last?.type === "stats") last.stats.push(b);
      else out.push({ type: "stats", stats: [b] });
    } else out.push(b);
  }
  return out;
}

/** *emphasis* and **more of it**. */
function inline(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).map((s, i) => {
    if (i % 2 === 0) return <WithHelpline key={i}>{s}</WithHelpline>;
    return s.startsWith("**") ? <strong key={i}>{s.slice(2, -2)}</strong> : <em key={i}>{s.slice(1, -1)}</em>;
  });
}

function Exhibit({ messages, caption, chat, doc }: { messages: QuotedMessage[]; caption: string; chat?: string; doc: ReportDoc }) {
  const days: QuotedMessage[][] = [];
  for (const m of messages) {
    const last = days[days.length - 1];
    if (last && dayOf(last[0].at) === dayOf(m.at)) last.push(m);
    else days.push([m]);
  }
  return (
    <figure className="exhibit">
      {days.map((day) => (
        <div key={day[0].at}>
          <p className="exhibit-day">
            {chat && `${chat}, `}
            {longDate(day[0].at)}
          </p>
          <Bubbles
            said={day.map((m) => ({
              who: doc.people[m.who]?.name ?? "",
              mine: m.who === doc.me,
              text: m.text,
              kind: m.kind,
              time: clock(m.at),
            }))}
          />
        </div>
      ))}
      {caption && (
        <figcaption>
          <Hand>{caption}</Hand>
        </figcaption>
      )}
    </figure>
  );
}

export function LetterBody({ doc, writer }: { doc: ReportDoc; writer: WriterId }) {
  return group(doc.blocks).map((b, i) => {
    switch (b.type) {
      case "heading":
        return <h2 key={i}>{b.text}</h2>;
      case "text":
        return <p key={i}>{inline(b.text)}</p>;
      case "list":
        return (
          <ul key={i} className="points">
            {b.items.map((item, k) => (
              <li key={k}>{inline(item)}</li>
            ))}
          </ul>
        );
      case "exhibit":
        return <Exhibit key={i} messages={b.messages} caption={b.caption} chat={b.chat === undefined ? undefined : doc.chats?.[b.chat]} doc={doc} />;
      case "stats":
        return (
          <dl key={i} className="figures">
            {b.stats.map((s, k) => (
              <div key={k}>
                <dt>{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
          </dl>
        );
      case "cast":
        return (
          <ul key={i} className="cast">
            {b.cards.map((c, k) => (
              <li key={k}>
                <Stamp bird={c.bird} size={92} label={c.bird} />
                <div>
                  <h3>{c.who === undefined ? doc.chats?.[c.chat!] : doc.people[c.who]?.name}</h3>
                  <Hand>{c.title}</Hand>
                  {c.text && <p>{inline(c.text)}</p>}
                </div>
              </li>
            ))}
          </ul>
        );
      case "draft":
        return <Draft key={i} text={b.text} />;
      case "chart":
        return <ChartView key={i} chart={b.chart} cast={doc} />;
      case "verdict":
        return (
          <blockquote key={i} className="verdict">
            <p>{inline(b.text)}</p>
            <footer>
              <Hand>{WRITERS[writer].name}</Hand>
              <Bird name={WRITERS[writer].bird} size={76} />
            </footer>
          </blockquote>
        );
    }
  });
}

export const listNames = (names: string[]): string => {
  if (names.length > 6) return `${names.slice(0, 5).join(", ")} and ${names.length - 5} others`;
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};

/** A report, on paper. */
export function Letter({ doc, writer, date, byline, children, className = "" }: {
  doc: ReportDoc;
  writer: WriterId;
  date: number;
  byline: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const [day, year] = [shortDate(date).replace(/ \d{4}$/, ""), String(new Date(date).getUTCFullYear())];
  return (
    <article className={`letter ${className}`} dir="auto">
      <header>
        <div className="franked" dir="ltr">
          <Stamp bird={WRITERS[writer].bird} size={104} label={`${WRITERS[writer].name}, a ${WRITERS[writer].bird}`} />
          <Postmark top={BRAND.name} middle={day} bottom={year} />
        </div>
        <h1>{doc.title || "Untitled"}</h1>
        {doc.dek && <p className="dek">{doc.dek}</p>}
        <p className="byline">{byline}</p>
      </header>
      <LetterBody doc={doc} writer={writer} />
      {children}
    </article>
  );
}
