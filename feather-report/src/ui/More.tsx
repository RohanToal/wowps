"use client";

import { useState } from "react";
import { thousands } from "../engine/stats";
import type { ParsedChat } from "../engine/types";
import type { ChatDetail } from "../shared";
import { AnotherExport } from "./AnotherExport";
import { useBackend, wordsFor } from "./backend";
import { Trouble } from "./bits";
import { Gaps } from "./Gaps";

/** Takes another export of a chat, newer or older, and adds what isn't here yet. */
export function More({ chat, onAdded }: { chat: ChatDetail; onAdded: () => Promise<void> }) {
  const backend = useBackend();
  const [trouble, setTrouble] = useState("");
  const [added, setAdded] = useState("");

  const add = async (more: ParsedChat) => {
    setTrouble("");
    setAdded("");
    try {
      const count = await backend.addMessages(chat.id, more);
      setAdded(`${thousands(count)} ${count === 1 ? "message" : "messages"} added.`);
      await onAdded();
    } catch (e) {
      setTrouble(wordsFor(e));
    }
  };

  return (
    <div className="adding">
      <Gaps source={chat.source} total={chat.total} cut={chat.cut} holes={chat.holes} />
      <AnotherExport title={chat.title} onFound={add} />
      {added && (
        <p className="added" role="status">
          {added}
        </p>
      )}
      {trouble && <Trouble>{trouble}</Trouble>}
    </div>
  );
}
