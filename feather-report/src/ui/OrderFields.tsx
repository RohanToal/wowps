"use client";

import { useId } from "react";
import { WRITERS, type WriterId } from "../engine/writers";
import { Stamp } from "./bits";

const LANGUAGES = [
  "English", "Arabic", "Bengali", "Chinese (Simplified)", "Chinese (Traditional)", "Czech", "Danish", "Dutch", "Finnish", "French",
  "German", "Greek", "Hebrew", "Hindi", "Hungarian", "Indonesian", "Italian", "Japanese", "Korean", "Malay", "Norwegian", "Persian",
  "Polish", "Portuguese", "Romanian", "Russian", "Spanish", "Swedish", "Tagalog", "Thai", "Turkish", "Ukrainian", "Urdu", "Vietnamese",
];

const KEY = "feather-language";

/** What they chose last time, or else what their browser speaks. Only call this in the browser. */
export function usualLanguage(): string {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved;
  } catch {
    // Storage can be switched off.
  }
  const code = navigator.language?.split("-")[0];
  const name = code ? new Intl.DisplayNames(["en"], { type: "language" }).of(code) : undefined;
  return name && LANGUAGES.some((l) => l.startsWith(name)) ? name : "English";
}

export function rememberLanguage(language: string): void {
  try {
    localStorage.setItem(KEY, language);
  } catch {
    // Then it's asked again next time.
  }
}

export function PickWriter({ value, onChange, note }: { value: WriterId; onChange: (writer: WriterId) => void; note?: string }) {
  return (
    <fieldset>
      <legend>Who should write it?</legend>
      {note && <p className="small">{note}</p>}
      <div className="pick-writer">
        {Object.values(WRITERS).map((w) => (
          <label key={w.id}>
            <input type="radio" name="writer" checked={value === w.id} onChange={() => onChange(w.id)} />
            <Stamp bird={w.bird} size={76} />
            <span>
              <b>{w.name}</b>
              <small>{w.blurb}</small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function PickLanguage({ value, onChange }: { value: string; onChange: (language: string) => void }) {
  const id = useId();
  return (
    <label className="field">
      <span>Language of the report</span>
      <input list={id} value={value} maxLength={40} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
      <datalist id={id}>
        {LANGUAGES.map((l) => (
          <option key={l} value={l} />
        ))}
      </datalist>
      <small>The chat can be in any language, or several.</small>
    </label>
  );
}

export function Context({ value, onChange, writer }: { value: string; onChange: (text: string) => void; writer: WriterId }) {
  return (
    <label className="field">
      <span>Anything {WRITERS[writer].name} should know?</span>
      <textarea
        value={value}
        maxLength={4000}
        placeholder="How you met, who’s related to whom, what happened off the chat"
        onChange={(e) => onChange(e.target.value)}
      />
      <small>You can leave this empty. Nobody else sees it, though it can shape what the report says.</small>
    </label>
  );
}
