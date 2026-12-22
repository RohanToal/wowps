"use client";

import { useState } from "react";
import type { Opened } from "../engine/parse";
import { thousands } from "../engine/stats";
import { Problem, type ChatDetail } from "../shared";
import { useBackend, wordsFor } from "./backend";
import { Trouble } from "./bits";
import { Slot } from "./setup/GetFile";

/** Takes a newer export of the same chat and adds what wasn't there before. */
export function Newer({ chat, onAdded }: { chat: ChatDetail; onAdded: () => Promise<void> }) {
  const backend = useBackend();
  const [trouble, setTrouble] = useState("");
  const [added, setAdded] = useState("");

  const add = async (opened: Opened) => {
    setTrouble("");
    setAdded("");
    try {
      let parsed = opened.type === "chat" ? opened.chat : null;
      if (opened.type === "choose") {
        // An export of a whole account: find this conversation in it by name.
        const same = opened.conversations.find((c) => c.title === chat.title);
        if (!same) throw new Problem("not-there", `There’s no conversation called ${chat.title} in that file.`);
        parsed = await same.open();
      }
      const known = new Set(chat.people.flatMap((p) => [p.name, ...p.aliases]));
      if (!parsed!.messages.some((m) => known.has(m.from))) throw new Problem("other-chat", "None of these people are in that file. Is it the right chat?");
      const count = await backend.addMessages(chat.id, parsed!, chat.to);
      setAdded(`${thousands(count)} new ${count === 1 ? "message" : "messages"} added.`);
      await onAdded();
    } catch (e) {
      setTrouble(wordsFor(e));
    }
  };

  return (
    <>
      <Slot onOpened={(o) => void add(o)} action="Choose the new export" many />
      {added && (
        <p className="added" role="status">
          {added}
        </p>
      )}
      {trouble && <Trouble>{trouble}</Trouble>}
    </>
  );
}
