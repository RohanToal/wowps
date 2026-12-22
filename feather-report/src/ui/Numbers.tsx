"use client";

import { useEffect, useState } from "react";
import { chartFrom } from "../engine/markup";
import { longDate, percent, shortDate, thousands } from "../engine/stats";
import { Problem, type ChatNumbers } from "../shared";
import { useBackend, wordsFor } from "./backend";
import { Busy, Trouble } from "./bits";
import { ChartView, Weekdays } from "./charts";
import { useNav } from "./nav";
import { NothingHere } from "./ReportScreen";
import { Page } from "./Shell";

/** Everything that was counted. No opinions on this page. */
export function Numbers({ id }: { id: string }) {
  const backend = useBackend();
  const { Link } = useNav();
  const [data, setData] = useState<ChatNumbers | null>(null);
  const [trouble, setTrouble] = useState<unknown>(null);
  useEffect(() => {
    backend.getNumbers(id).then(setData, setTrouble);
  }, [backend, id]);

  if (trouble instanceof Problem && (trouble.status === 404 || trouble.status === 401)) return <NothingHere />;
  if (!data) return <Page className="narrow stack">{trouble ? <Trouble>{wordsFor(trouble)}</Trouble> : <Busy>Counting</Busy>}</Page>;

  const { stats, people, me } = data;
  const cast = { people, me };
  const present = [...stats.people].filter((p) => p.messages > 0).sort((a, b) => b.messages - a.messages);
  const name = (who: number) => people[who].name;
  const favourites = present.filter((p) => p.favourites.length > 0 || p.emojis.length > 0).slice(0, 10);
  const figures: [string, string][] = [
    [thousands(stats.total), "messages"],
    [`${thousands(stats.daysActive)}`, `days with at least one, out of ${thousands(stats.daysSpanned)}`],
    [thousands(stats.conversations), "separate conversations"],
    [thousands(stats.longestStreak), "days in a row, at best"],
    [thousands(stats.busiest.count), `on the busiest day, ${longDate(stats.busiest.day)}`],
    ...(stats.silence ? [[`${thousands(stats.silence.days)}`, `days of silence from ${shortDate(stats.silence.from)}, broken by ${name(stats.silence.brokenBy)}`] as [string, string]] : []),
  ];

  return (
    <Page className="narrow">
      <p>
        <Link href={`/chats/${id}`} className="more">
          {data.title}
        </Link>
      </p>
      <article className="letter numbers">
        <header>
          <h1>The numbers</h1>
          <p className="dek">Everything we counted, and nobody’s opinion about it.</p>
        </header>
        <dl className="figures">
          {figures.map(([value, label]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {(["balance", "timeline", "starters", "replies", "clock"] as const).map((kind) => {
          const chart = chartFrom(kind, stats);
          return chart && <ChartView key={kind} chart={chart} cast={cast} />;
        })}
        <Weekdays counts={stats.weekdays} />

        <h2>Person by person</h2>
        <div className="scroll" tabIndex={0} role="region" aria-label="Person by person">
          <table>
            <thead>
              <tr>
                <th scope="col">Name</th>
                {["Messages", "Share", "Words", "Words each", "Questions", "Laughs", "Sorry", "Photos", "Voice notes", "After midnight", "Asked twice"].map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {present.slice(0, 40).map((p) => (
                <tr key={p.who}>
                  <th scope="row">{name(p.who)}</th>
                  <td>{thousands(p.messages)}</td>
                  <td>{percent(p.share)}</td>
                  <td>{thousands(p.words)}</td>
                  <td>{(p.words / p.messages).toFixed(1)}</td>
                  <td>{thousands(p.questions)}</td>
                  <td>{thousands(p.laughs)}</td>
                  <td>{thousands(p.sorries)}</td>
                  <td>{thousands(p.photos)}</td>
                  <td>{thousands(p.voice)}</td>
                  <td>{thousands(p.nights)}</td>
                  <td>{thousands(p.chased)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small">“Asked twice” counts the times someone wrote again after at least an hour with no answer.</p>

        {favourites.length > 0 && (
          <>
            <h2>Their own words</h2>
            <dl className="words">
              {favourites.map((p) => (
                <div key={p.who}>
                  <dt>{name(p.who)}</dt>
                  <dd>
                    {p.favourites.slice(0, 6).map(([word, n]) => (
                      <span key={word}>
                        {word} <small>{n}</small>
                      </span>
                    ))}
                    {p.emojis.slice(0, 4).map(([emoji, n]) => (
                      <span key={emoji}>
                        {emoji} <small>{n}</small>
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="small">Words each person uses far more than the others here, with how often.</p>
          </>
        )}
      </article>
    </Page>
  );
}
