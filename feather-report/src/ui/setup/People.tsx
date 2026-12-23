"use client";

import { useMemo, useState, type ReactNode } from "react";
import { CAST } from "../../engine/birds";
import { isNumber, likelySame, mergePeople, splitPerson, type Draft } from "../../engine/people";
import { shortDate, thousands } from "../../engine/stats";
import type { ParsedChat } from "../../engine/types";
import { Stamp } from "../bits";
import { Gaps } from "../Gaps";
import { listNames } from "../Letter";

const FIRST = 12;

/** What came out of the file, and whether that seems to be all of it. */
export function Held({ parsed: { source, messages, cut, holes }, leftOut, onMore, children }: {
  parsed: ParsedChat;
  /** Names of files that were picked as well and couldn't be used. */
  leftOut: string[];
  onMore?: () => void;
  /** What they have added already. */
  children?: ReactNode;
}) {
  const [from, to] = [messages[0], messages[messages.length - 1]].map((m) => shortDate(m.at));
  return (
    <section className="held">
      <p>
        <b>{thousands(messages.length)} messages</b>
        {from === to ? ` from ${from}` : `, ${from} to ${to}`}
      </p>
      {children}
      <Gaps source={source} total={messages.length} cut={cut} holes={holes} />
      {leftOut.length > 0 && (
        <p>
          No chat could be read in {listNames(leftOut)}, so {leftOut.length === 1 ? "that was" : "those were"} left out.
        </p>
      )}
      {onMore && (
        <button type="button" className={(cut || holes) && !children ? "btn small" : "text-btn"} onClick={onMore}>
          Add more of this chat
        </button>
      )}
    </section>
  );
}

/** Fix names, join up duplicates, and say which one is you. */
export function People({ held, parsed, people, me, onChange, onDone }: {
  held: ReactNode;
  parsed: ParsedChat;
  people: Draft[];
  me: Draft | null;
  onChange: (people: Draft[], me: Draft | null) => void;
  onDone: () => void;
}) {
  const [all, setAll] = useState(() => me !== null && people.indexOf(me) >= FIRST);
  const [apart, setApart] = useState<string[]>([]);
  const [joining, setJoining] = useState(false);
  const pairs = useMemo(() => likelySame(people.slice(0, 60), parsed), [people, parsed]);
  const pairKey = ([a, b]: [Draft, Draft]) => `${a.aliases[0]}\0${b.aliases[0]}`;
  const ask = pairs.find((p) => !apart.includes(pairKey(p)));

  const rename = (who: Draft, name: string) => {
    const changed = { ...who, name };
    onChange(
      people.map((p) => (p === who ? changed : p)),
      me === who ? changed : me,
    );
  };
  const merge = (keep: Draft, other: Draft) => {
    const next = mergePeople(people, keep, other);
    const joined = next.find((p) => p.aliases.includes(keep.aliases[0]))!;
    onChange(next, me === keep || me === other ? joined : me);
  };
  const split = (who: Draft) => {
    const next = splitPerson(people, who, parsed);
    onChange(next, me === who ? next.find((p) => p.aliases.includes(who.aliases[0]))! : me);
  };
  /** Always keep the fuller name. */
  const join = ([a, b]: [Draft, Draft]) => (isNumber(a.name) || (!isNumber(b.name) && b.name.length > a.name.length) ? merge(b, a) : merge(a, b));

  const shown = all ? people : people.slice(0, FIRST);
  return (
    <>
      <h1>{people.length === 2 ? "Which one is you?" : "Who’s who?"}</h1>
      <p className="lead">Fix any names that look wrong. Frank uses them as they are.</p>
      {held}

      {ask && (
        <div className="heads-up" role="status">
          <p>
            Are <b>{ask[0].name}</b> and <b>{ask[1].name}</b> the same person?
          </p>
          <p className="actions">
            <button type="button" className="btn small" onClick={() => join(ask)}>
              Yes, join them up
            </button>
            <button type="button" className="btn quiet small" onClick={() => setApart([...apart, pairKey(ask)])}>
              No, two people
            </button>
          </p>
        </div>
      )}

      <ul className="people">
        {shown.map((p) => (
          <li key={p.aliases[0]} className={p === me ? "me" : undefined}>
            <Stamp bird={CAST[people.indexOf(p) % CAST.length]} size={76} />
            <div>
              <label>
                <span className="sr">Name</span>
                <input value={p.name} maxLength={80} autoComplete="off" onChange={(e) => rename(p, e.target.value)} />
              </label>
              <p className="small">
                {thousands(p.messages)} {p.messages === 1 ? "message" : "messages"}
                {p.aliases.length > 1 && (
                  <>
                    {", "}as {p.aliases.join(" and ")}{" "}
                    <button type="button" className="text-btn" onClick={() => split(p)}>
                      Take apart
                    </button>
                  </>
                )}
              </p>
              <div className="person-row">
                <label className="pick">
                  <input type="radio" name="me" checked={p === me} onChange={() => onChange(people, p)} />
                  This is me
                </label>
                {joining && people.length > 2 && (
                  <label className="join">
                    <span className="sr">Same person as</span>
                    <select value="" onChange={(e) => merge(people[Number(e.target.value)], p)}>
                      <option value="" disabled>
                        Same person as…
                      </option>
                      {people.slice(0, 200).map((o, k) =>
                        o === p ? null : (
                          <option key={o.aliases[0]} value={k}>
                            {o.name}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <p className="actions">
        {!all && people.length > FIRST && (
          <button type="button" className="text-btn" onClick={() => setAll(true)}>
            Show all {people.length} people
          </button>
        )}
        {people.length > 2 && !joining && (
          <button type="button" className="text-btn" onClick={() => setJoining(true)}>
            Someone’s in here twice
          </button>
        )}
      </p>
      <div className="next">
        <button type="button" className="btn" disabled={!me} onClick={onDone}>
          {me ? "That’s everyone" : "Pick which one is you"}
        </button>
      </div>
    </>
  );
}
