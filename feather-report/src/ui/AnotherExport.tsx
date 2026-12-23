"use client";

import { useState } from "react";
import { checked, MIN_MESSAGES, type Conversation, type Opened } from "../engine/parse";
import { shortDate, thousands } from "../engine/stats";
import type { ParsedChat } from "../engine/types";
import { wordsFor } from "./backend";
import { Trouble } from "./bits";
import { Slot } from "./setup/GetFile";

/** Conversations to pick one from, with a search when there are many. */
export function Conversations({ list, least = MIN_MESSAGES, onPick }: {
  list: Conversation[];
  /** How many messages it takes. */
  least?: number;
  onPick: (chat: ParsedChat, id: string) => void | Promise<void>;
}) {
  const [find, setFind] = useState("");
  const [opening, setOpening] = useState<string | null>(null);
  const [trouble, setTrouble] = useState("");
  const needle = find.trim().toLowerCase();
  const found = needle ? list.filter((c) => c.title.toLowerCase().includes(needle)) : list;

  const open = async (c: Conversation) => {
    setOpening(c.id);
    setTrouble("");
    try {
      await onPick(checked(await c.open(), least), c.id);
    } catch (e) {
      setTrouble(wordsFor(e));
    }
    setOpening(null);
  };

  return (
    <>
      {list.length > 8 && (
        <label className="field">
          <span className="sr">Find a conversation</span>
          <input type="search" placeholder="Find by name" value={find} onChange={(e) => setFind(e.target.value)} />
        </label>
      )}
      {trouble && <Trouble>{trouble}</Trouble>}
      <ul className="conversations">
        {found.slice(0, 80).map((c) => (
          <li key={c.id}>
            <button type="button" disabled={opening !== null} onClick={() => void open(c)}>
              <b>{c.title}</b>
              <span className="small">{opening === c.id ? "Opening it" : `${thousands(c.count)} ${c.count === 1 ? "message" : "messages"}, last one ${shortDate(c.last)}`}</span>
            </button>
          </li>
        ))}
      </ul>
      {found.length === 0 && <p>No conversation by that name.</p>}
      {found.length > 80 && <p className="small">And {thousands(found.length - 80)} more. Search by name to find them.</p>}
    </>
  );
}

/** Takes another export of a chat that is already here. When there are many conversations in it, the one with the same name is the one. */
export function AnotherExport({ title, onFound }: { title: string | null; onFound: (chat: ParsedChat) => void | Promise<void> }) {
  const [list, setList] = useState<Conversation[] | null>(null);
  const [trouble, setTrouble] = useState("");

  const opened = async (result: Opened) => {
    setList(null);
    setTrouble("");
    try {
      if (result.type === "chat") return await onFound(result.chat);
      const same = result.conversations.filter((c) => c.title === title);
      if (same.length === 1) await onFound(checked(await same[0].open(), 1));
      else setList(result.conversations);
    } catch (e) {
      setTrouble(wordsFor(e));
    }
  };

  return (
    <>
      <Slot onOpened={(o) => void opened(o)} least={1} />
      {trouble && <Trouble>{trouble}</Trouble>}
      {list && (
        <div className="several" role="status">
          <p>There are {thousands(list.length)} conversations in that file. Which one belongs to this chat?</p>
          <Conversations
            list={list}
            least={1}
            onPick={async (chat) => {
              await onFound(chat);
              setList(null);
            }}
          />
        </div>
      )}
    </>
  );
}
