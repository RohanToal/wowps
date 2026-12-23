"use client";

import { useState } from "react";
import { checked, type Conversation } from "../../engine/parse";
import { grow, listPeople, type Draft } from "../../engine/people";
import { thousands } from "../../engine/stats";
import type { ParsedChat } from "../../engine/types";
import { AnotherExport, Conversations } from "../AnotherExport";
import { wordsFor } from "../backend";
import { Trouble } from "../bits";
import { listNames } from "../Letter";

export type Grown = NonNullable<ReturnType<typeof grow>>;

/** Finds the rest of a chat that hasn't been sent yet: in another export, or under another name in the same one. */
export function MoreOfIt({ parsed, people, others, onAdded }: {
  parsed: ParsedChat;
  people: Draft[];
  /** What else was in the file this chat came from. */
  others: Conversation[];
  onAdded: (grown: Grown, id?: string) => void;
}) {
  const [asking, setAsking] = useState<ParsedChat | null>(null);
  const [trouble, setTrouble] = useState("");

  const add = (more: ParsedChat, sure = false, id?: string) => {
    setTrouble("");
    setAsking(null);
    try {
      const grown = grow(parsed, people, more, sure);
      if (!grown) return setAsking(more);
      if (!grown.added) return setTrouble("Everything in there is already here.");
      checked(grown.parsed);
      onAdded(grown, id);
    } catch (e) {
      setTrouble(wordsFor(e));
    }
  };

  return (
    <>
      <h1>Where’s the rest of it?</h1>
      <p className="lead">Choose another export of this chat, older or newer, or the other files it came in. What’s in both is only kept once.</p>
      <AnotherExport title={parsed.title} onFound={(more) => add(more)} />
      {trouble && <Trouble>{trouble}</Trouble>}
      {asking && (
        <div className="heads-up" role="alert">
          <p>
            That looks like a different chat: {thousands(asking.messages.length)} messages between{" "}
            <b>{listNames(listPeople(asking).map((p) => p.name))}</b>. Put them together anyway? That makes sense when it’s the same person on another number, or the same group in a new chat.
          </p>
          <p className="actions">
            <button type="button" className="btn small" onClick={() => add(asking, true)}>
              Put them together
            </button>
            <button type="button" className="btn quiet small" onClick={() => setAsking(null)}>
              Leave it out
            </button>
          </p>
        </div>
      )}
      {others.length > 0 && (
        <section className="others">
          <h2>Or is it under another name?</h2>
          <p>Someone with a second number or an email address has a conversation for each, and so does a group that moved to a new one. Pick it and it becomes part of this chat.</p>
          <Conversations list={others} least={1} onPick={(more, id) => add(more, true, id)} />
        </section>
      )}
    </>
  );
}
