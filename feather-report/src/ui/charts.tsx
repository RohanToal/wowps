"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { Chart, Comparison } from "../engine/markup";
import { isNumber } from "../engine/people";
import { duration, percent, thousands } from "../engine/stats";
import { useWidth } from "./hooks";

export interface Cast {
  people: { id: number; name: string }[];
  me: number;
}

const nameIn = (cast: Cast, id: number) => cast.people.find((p) => p.id === id)?.name ?? "";
/** Colours belong to people: the reader is blue and the other one red, here and in the bubbles. */
const colourIn = (cast: Cast, id: number) => (id === cast.me ? "var(--s2)" : "var(--s1)");
const who = (cast: Cast, id: number) => (id === cast.me ? `${nameIn(cast, id)} (you)` : nameIn(cast, id));

function Frame({ title, note, legend, head, rows, children }: {
  title: string;
  note?: string;
  legend?: { name: string; colour: string }[];
  head: string[];
  rows: (string | number)[][];
  children: ReactNode;
}) {
  return (
    <figure className="chart" dir="ltr">
      <figcaption>
        <b>{title}</b>
        {note && <span>{note}</span>}
      </figcaption>
      {legend && (
        <ul className="legend">
          {legend.map((l) => (
            <li key={l.name}>
              <i style={{ background: l.colour }} />
              {l.name}
            </li>
          ))}
        </ul>
      )}
      <Plot>{children}</Plot>
      <details className="as-table">
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, k) => (k === 0 ? <th key={k} scope="row">{cell}</th> : <td key={k}>{cell}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Shows a tooltip over whichever mark is pointed at or focused. Marks carry their own words in data attributes. */
function Plot({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; value: string; label: string } | null>(null);
  const show = (target: EventTarget) => {
    const mark = target instanceof Element ? target.closest<HTMLElement>("[data-value]") : null;
    if (!mark || !box.current) return setTip(null);
    const m = mark.getBoundingClientRect();
    const b = box.current.getBoundingClientRect();
    setTip({
      x: Math.min(Math.max(m.left + m.width / 2 - b.left, 70), Math.max(70, b.width - 70)),
      y: m.top - b.top,
      value: mark.dataset.value!,
      label: mark.dataset.label ?? "",
    });
  };
  return (
    <div
      className="plot"
      ref={box}
      onPointerMove={(e) => show(e.target)}
      onPointerDown={(e) => show(e.target)}
      onPointerLeave={() => setTip(null)}
      onFocus={(e) => show(e.target)}
      onBlur={() => setTip(null)}
    >
      {children}
      {tip && <Tip {...tip} />}
    </div>
  );
}

const Tip = ({ x, y, value, label }: { x: number; y: number; value: string; label: string }) => (
  <div className="tip" style={{ left: x, top: y }} aria-hidden>
    <b>{value}</b> {label}
  </div>
);

/** One whole, split between people. */
function Split({ parts, thin = false }: { parts: { name: string; value: number; colour: string; what: string }[]; thin?: boolean }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  return (
    <div className={`split${thin ? " thin" : ""}`}>
      {parts
        .filter((p) => p.value > 0)
        .map((p) => {
          const share = p.value / total;
          return (
            <div
              key={p.name}
              className="part"
              style={{ flexGrow: p.value, background: p.colour }}
              tabIndex={0}
              role="img"
              aria-label={`${p.name}: ${thousands(p.value)} ${p.what}, ${percent(share)}`}
              data-value={`${thousands(p.value)} ${p.what}`}
              data-label={p.name}
            >
              {share > 0.15 && percent(share)}
            </div>
          );
        })}
    </div>
  );
}

/** Chats have longer names than people, so theirs go above the bars instead of beside them. */
function Bars({ rows, above }: { above?: boolean; rows: { key: number; name: string; value: number; label: string; more: string; note?: string; colour?: string }[] }) {
  const most = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className={above ? "bars above" : "bars"}>
      {rows.map((r) => (
        <li key={r.key} tabIndex={0} aria-label={`${r.name}: ${r.label}. ${r.more}`}>
          {/* Phone numbers begin alike, so theirs are cut off at the front. */}
          <span className={isNumber(r.name) ? "bar-name number" : "bar-name"}>
            <bdi>{r.name}</bdi>
          </span>
          <span className="bar-track">
            <span className="bar" style={{ width: `calc((100% - 5.2rem) * ${r.value / most})`, background: r.colour }} data-value={r.more} data-label={r.name} />
            <span className="bar-value">{r.label}</span>
          </span>
          {r.note && <span className="bar-note">{r.note}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Upright columns with one keyboard stop: arrows move between them. They count everyone together, so they take nobody's colour. */
export function Columns({ values, name, axis, what }: { values: number[]; name: (i: number) => string; axis: (i: number) => string | null; what: string }) {
  const [active, setActive] = useState<number | null>(null);
  const most = Math.max(...values, 1);
  const top = values.indexOf(most);
  const move = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setActive((a) => Math.min(values.length - 1, Math.max(0, (a ?? top) + step)));
  };
  return (
    <div
      className={`columns${values.length < 10 ? " few" : ""}`}
      style={{ gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))` }}
      tabIndex={0}
      role="img"
      aria-label={`Most ${what} ${name(top)}: ${thousands(most)}. Use the arrow keys to read the others.`}
      onKeyDown={move}
      onFocus={() => setActive(top)}
      onBlur={() => setActive(null)}
    >
      {values.map((v, i) => (
        <div key={i} className={`column${active === i ? " active" : ""}`} data-value={`${thousands(v)} ${what}`} data-label={name(i)}>
          <span className="column-bar" style={{ height: `${(v / most) * 100}%` }}>
            {i === top && active === null && <span className={`column-top${i < 2 ? " left" : i > values.length - 3 ? " right" : ""}`}>{thousands(v)}</span>}
          </span>
        </div>
      ))}
      {values.map((_, i) => (
        <span key={i} className="column-axis" aria-hidden>
          {axis(i)}
        </span>
      ))}
      {active !== null && (
        <div className="tip" aria-live="polite" style={{ left: `clamp(70px, ${((active + 0.5) / values.length) * 100}%, calc(100% - 70px))`, top: `calc(140px * ${1 - values[active] / most})` }}>
          <b>
            {thousands(values[active])} {what}
          </b>{" "}
          {name(active)}
        </div>
      )}
    </div>
  );
}

const monthName = (at: number) => new Date(at).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const weekName = (at: number) => `week of ${new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}`;

/** The next round number up, for the top of an axis. */
function roundUp(n: number): number {
  const base = 10 ** Math.floor(Math.log10(Math.max(n, 1)));
  return base * ([1, 2, 4, 5, 10].find((k) => k * base >= n) ?? 10);
}

function Timeline({ unit, buckets }: { unit: "week" | "month"; buckets: { start: number; count: number }[] }) {
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box, 600);
  const [active, setActive] = useState<number | null>(null);
  const name = unit === "month" ? monthName : weekName;
  const height = 170;
  const most = Math.max(...buckets.map((b) => b.count));
  const peak = buckets.findIndex((b) => b.count === most);
  const top = Math.max(roundUp(most), 2);
  const ticks = [0, top / 2, top];
  const [left, right, head, foot] = [thousands(top).length * 8 + 14, 6, 26, 24];
  const last = buckets.length - 1;
  const x = (i: number) => left + (i / last) * (width - left - right);
  const y = (n: number) => head + (1 - n / top) * (height - head - foot);
  const path = buckets.map((b, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(b.count).toFixed(1)}`).join("");
  const point = (e: PointerEvent) => {
    const at = (e.clientX - box.current!.getBoundingClientRect().left - left) / (width - left - right);
    setActive(Math.min(last, Math.max(0, Math.round(at * last))));
  };
  const move = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setActive((a) => Math.min(last, Math.max(0, (a ?? peak) + step)));
  };
  const side = (i: number) => (x(i) < 80 ? "at-start" : x(i) > width - 80 ? "at-end" : "");
  const shown = active ?? peak;
  return (
    <div
      ref={box}
      className="timeline"
      tabIndex={0}
      role="img"
      aria-label={`${thousands(most)} messages at the busiest, ${name(buckets[peak].start)}. Use the arrow keys to read the others.`}
      onPointerMove={point}
      onPointerDown={point}
      onPointerLeave={() => setActive(null)}
      onKeyDown={move}
      onFocus={() => setActive(peak)}
      onBlur={() => setActive(null)}
    >
      <svg width={width} height={height} aria-hidden>
        {ticks.map((n) => (
          <g key={n}>
            <line x1={left} x2={width} y1={y(n)} y2={y(n)} stroke="var(--grid)" />
            <text x={left - 8} y={y(n)} dy="0.32em" className="tick" textAnchor="end">
              {thousands(n)}
            </text>
          </g>
        ))}
        <path d={`${path}L${x(last)} ${y(0)}L${x(0)} ${y(0)}Z`} fill="var(--s0)" opacity="0.12" />
        <path d={path} fill="none" stroke="var(--s0)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {active !== null && <line x1={x(active)} x2={x(active)} y1={head} y2={y(0)} stroke="var(--ink-2)" />}
        <circle cx={x(shown)} cy={y(buckets[shown].count)} r="5" fill="var(--s0)" stroke="var(--paper)" strokeWidth="2" />
        <text x={x(0)} y={height - 5} className="tick">
          {name(buckets[0].start)}
        </text>
        <text x={x(last)} y={height - 5} className="tick" textAnchor="end">
          {name(buckets[last].start)}
        </text>
      </svg>
      <div className={`tip ${side(shown)}${active === null ? " resting" : ""}`} style={{ left: x(shown), top: y(buckets[shown].count) - 4 }} aria-live={active === null ? undefined : "polite"}>
        <b>{thousands(buckets[shown].count)}</b> {name(buckets[shown].start)}
      </div>
    </div>
  );
}

const hourName = (h: number) => (h === 0 ? "midnight" : h === 12 ? "noon" : h < 12 ? `${h}am` : `${h - 12}pm`);
const THIRDS = ["At the beginning", "In the middle", "Lately"];

/** What is set side by side when several chats are read. Each is about the reader, except how big the chats are. */
const COMPARED: Record<Comparison, { title: (reader: string) => string; note?: string; head: string; say: (value: number) => string; more: string; even?: boolean }> = {
  sizes: { title: () => "How much there is in each chat", head: "Messages", say: thousands, more: "messages" },
  share: { title: (r) => `How much of each chat ${r} wrote`, head: "Share of the messages", say: percent, more: "of the messages", even: true },
  first: { title: (r) => `How often ${r} starts the conversation`, head: "Share of the conversations", say: percent, more: "of the conversations", even: true },
  waits: { title: (r) => `How long ${r} takes to answer`, note: "The usual wait, when the other one starts", head: "Usual wait", say: duration, more: "usually" },
};

export function ChartView({ chart, cast }: { chart: Chart; cast: Cast }) {
  const name = (id: number) => who(cast, id);
  switch (chart.kind) {
    case "balance": {
      const rows = chart.rows.map((r) => [name(r.who), thousands(r.value), percent(r.value / chart.total)]);
      const head = ["Person", "Messages", "Share"];
      if (chart.rows.length === 2) {
        const parts = chart.rows.map((r) => ({ name: name(r.who), value: r.value, colour: colourIn(cast, r.who), what: "messages" }));
        return (
          <Frame title="Who sent the messages" legend={parts} head={head} rows={rows}>
            <Split parts={parts} />
          </Frame>
        );
      }
      return (
        <Frame title="Who sent the messages" head={head} rows={rows}>
          <Bars rows={topRows(chart.rows, cast, (v) => `${percent(v / chart.total)} of the messages`)} />
        </Frame>
      );
    }
    case "starters": {
      const pair = chart.rows.length === 2;
      const thirds = pair && chart.rows.every((r) => r.thirds);
      const head = thirds ? ["Person", ...THIRDS, "All"] : ["Person", "Started"];
      const rows = chart.rows.map((r) => [name(r.who), ...(thirds ? r.thirds! : []), r.value]);
      const part = (id: number, value: number) => ({ name: name(id), value, colour: colourIn(cast, id), what: value === 1 ? "conversation" : "conversations" });
      if (!pair) {
        return (
          <Frame title="Who starts the conversations" head={head} rows={rows}>
            <Bars rows={topRows(chart.rows, cast, (v) => `${percent(v / chart.total)} of ${thousands(chart.total)} conversations`)} />
          </Frame>
        );
      }
      // Everyone keeps their place in every row, so the eye can follow the line between them.
      const order = [...chart.rows].sort((a, b) => a.who - b.who);
      return (
        <Frame title="Who starts the conversations" legend={order.map((r) => part(r.who, r.value))} head={head} rows={rows}>
          {thirds ? (
            <dl className="split-rows">
              {THIRDS.map((label, i) =>
                order.some((r) => r.thirds![i] > 0) ? (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>
                      <Split thin parts={order.map((r) => part(r.who, r.thirds![i]))} />
                    </dd>
                  </div>
                ) : null,
              )}
            </dl>
          ) : (
            <Split parts={order.map((r) => part(r.who, r.value))} />
          )}
        </Frame>
      );
    }
    case "chats": {
      const { title, note, head, say, more, even } = COMPARED[chart.measure];
      return (
        <Frame title={title(nameIn(cast, cast.me))} note={note} head={["Chat", head]} rows={chart.rows.map((r) => [r.name, say(r.value)])}>
          <Bars
            above
            rows={chart.rows.map((r, i) => ({
              key: i,
              name: r.name,
              value: r.value,
              label: say(r.value),
              more: `${say(r.value)} ${more}`,
              colour: chart.measure === "sizes" ? "var(--s0)" : "var(--s2)",
              note: even ? `${percent(1 / r.people)} would be even between ${r.people}` : undefined,
            }))}
          />
        </Frame>
      );
    }
    case "timeline":
      return (
        <Frame
          title={`Messages per ${chart.unit}`}
          head={[chart.unit === "month" ? "Month" : "Week", "Messages"]}
          rows={chart.buckets.map((b) => [(chart.unit === "month" ? monthName : weekName)(b.start), thousands(b.count)])}
        >
          <Timeline unit={chart.unit} buckets={chart.buckets} />
        </Frame>
      );
    case "clock":
      return (
        <Frame title="What time it happens" head={["Hour", "Messages"]} rows={chart.hours.map((v, h) => [hourName(h), thousands(v)])}>
          <Columns values={chart.hours} what="messages" name={(h) => `at ${hourName(h)}`} axis={(h) => (h % 6 === 0 ? hourName(h) : null)} />
        </Frame>
      );
    case "replies": {
      const era = (m: number | null) => (m === null ? "not enough to tell" : duration(m));
      return (
        <Frame
          title="How long before the first answer"
          note="The usual wait, when the other one starts"
          head={["Person", "Usually", ...(chart.rows[0].thirds ? THIRDS : [])]}
          rows={chart.rows.map((r) => [name(r.who), duration(r.usual), ...(r.thirds ?? []).map(era)])}
        >
          <Bars
            rows={chart.rows.map((r) => ({
              key: r.who,
              name: name(r.who),
              value: r.usual,
              label: duration(r.usual),
              more: `${duration(r.usual)}, usually`,
              colour: colourIn(cast, r.who),
              note: r.thirds && r.thirds[0] !== null && r.thirds[2] !== null ? `${duration(r.thirds[0])} at the beginning, ${duration(r.thirds[2])} lately` : undefined,
            }))}
          />
        </Frame>
      );
    }
  }
}

/** The busiest eight, with the reader always one of them, and everyone else in one row. */
function topRows(rows: { who: number; value: number }[], cast: Cast, more: (value: number) => string) {
  let top = rows.slice(0, rows.length > 9 ? 8 : 9);
  const me = rows.find((r) => r.who === cast.me);
  if (me && !top.includes(me)) top = [...top.slice(0, -1), me];
  const rest = rows.filter((r) => !top.includes(r));
  const left = rest.reduce((n, r) => n + r.value, 0);
  return [
    ...top.map((r) => ({ key: r.who, name: who(cast, r.who), value: r.value, label: thousands(r.value), more: more(r.value), colour: colourIn(cast, r.who) })),
    ...(rest.length ? [{ key: -1, name: `${rest.length} others`, value: left, label: thousands(left), more: more(left), colour: "var(--s0)" }] : []),
  ];
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const Weekdays = ({ counts }: { counts: number[] }) => (
  <Frame title="Which days" head={["Day", "Messages"]} rows={counts.map((v, i) => [DAYS[i], thousands(v)])}>
    <Columns values={counts} what="messages" name={(i) => `on ${DAYS[i]}s`} axis={(i) => DAYS[i].slice(0, 3)} />
  </Frame>
);
