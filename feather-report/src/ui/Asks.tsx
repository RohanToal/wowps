"use client";

import { useId, useState } from "react";
import { optionsFor, type Answer, type Ask, type Pickable } from "../engine/followups";
import { Hand, WithHelpline } from "./bits";

export type Given = Pick<Answer, "picks" | "words">;
const NOTHING: Given = { picks: [], words: "" };

/** More people than this and the rest wait behind a button. */
const FIRST = 12;
const COUNTS: Record<number, string> = { 2: "two", 3: "three", 4: "four" };

/** One of the questions a report asks before it is written. Tap an answer again to take it back. */
export function AskField({ ask, value = NOTHING, pickable, ideas = [], onChange }: {
  ask: Ask;
  value?: Given;
  pickable: Pickable;
  /** Ready-made words for the box. */
  ideas?: string[];
  onChange: (value: Given) => void;
}) {
  const id = useId();
  const [all, setAll] = useState(false);
  const options = optionsFor(ask, pickable);
  const names = options.length - (ask.choices?.length ?? 0);
  // Coming back to a question, nobody who was picked may be hidden.
  const hidden = options.slice(FIRST, Math.max(FIRST, names)).some((o) => value.picks.includes(o.value));
  const shown = all || hidden || names <= FIRST ? options : [...options.slice(0, FIRST), ...options.slice(names)];
  const most = ask.most ?? 1;

  const tap = (option: string) =>
    onChange({
      ...value,
      picks: value.picks.includes(option) ? value.picks.filter((p) => p !== option) : [...value.picks, option].slice(-most),
    });

  return (
    <fieldset className="ask-field">
      <legend>
        {ask.question}
        {most > 1 && <small>Pick up to {COUNTS[most]}</small>}
      </legend>
      {shown.length > 0 && (
        <div className="chips">
          {shown.map((o) => (
            <button key={o.value} type="button" aria-pressed={value.picks.includes(o.value)} onClick={() => tap(o.value)}>
              {o.label}
            </button>
          ))}
          {shown.length < options.length && (
            <button type="button" className="more-chips" onClick={() => setAll(true)}>
              Show everyone
            </button>
          )}
        </div>
      )}
      {ask.words && (
        <textarea
          id={id}
          rows={options.length ? 1 : 2}
          value={value.words}
          maxLength={1500}
          aria-label={options.length ? `${ask.question} In your own words` : ask.question}
          placeholder={ask.words}
          onChange={(e) => onChange({ ...value, words: e.target.value })}
        />
      )}
      {ideas.length > 0 && (
        <ul className="questions">
          {ideas.map((idea) => (
            <li key={idea}>
              <button type="button" aria-pressed={value.words === idea} aria-controls={id} onClick={() => onChange({ ...value, words: value.words === idea ? "" : idea })}>
                <Hand>
                  <bdi>{idea}</bdi>
                </Hand>
              </button>
            </li>
          ))}
        </ul>
      )}
      {ask.note && value.picks.some((p) => ask.note!.picks.includes(p)) && (
        <p className="note" role="status">
          <WithHelpline>{ask.note.text}</WithHelpline>
        </p>
      )}
    </fieldset>
  );
}
