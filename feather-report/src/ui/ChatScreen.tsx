"use client";

import { useCallback, useEffect, useState } from "react";
import { shortDate, thousands } from "../engine/stats";
import { Problem, type ChatDetail } from "../shared";
import { useBackend, wordsFor } from "./backend";
import { Busy, Stamp, Trouble } from "./bits";
import { Catalogue } from "./Catalogue";
import { ReportRows, timeLeft } from "./Chats";
import { KIND_BIRDS } from "./Landing";
import { listNames } from "./Letter";
import { More } from "./More";
import { useNav } from "./nav";
import { NothingHere } from "./ReportScreen";
import { appName } from "./setup/guides";
import { Page } from "./Shell";
import { Sure } from "./Sure";

/** One chat: what has been written about it, and everything that still can be. */
export function ChatScreen({ id }: { id: string }) {
  const backend = useBackend();
  const { Link, go, anchor } = useNav();
  const [chat, setChat] = useState<ChatDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [trouble, setTrouble] = useState("");

  const load = useCallback(
    () =>
      backend.getChat(id).then(setChat, (e) => {
        if (e instanceof Problem && (e.status === 404 || e.status === 401)) setMissing(true);
        else setTrouble(wordsFor(e));
      }),
    [backend, id],
  );
  useEffect(() => {
    void load();
  }, [load]);

  // Arriving from the end of a report, the list is what they came for. It isn't there until now.
  const loaded = chat !== null;
  useEffect(() => {
    if (loaded && anchor() === "next") document.getElementById("next")?.scrollIntoView();
  }, [loaded, anchor]);

  if (missing) return <NothingHere />;
  if (!chat) {
    return <Page className="narrow stack">{trouble ? <Trouble>{trouble}</Trouble> : <Busy>Finding that chat</Busy>}</Page>;
  }
  return (
    <Page className="narrow stack">
      <div className="chat-title">
        <Stamp bird={KIND_BIRDS[chat.kind]} size={104} />
        <div>
          <h1>
            <bdi>{chat.title}</bdi>
          </h1>
          <p>
            {thousands(chat.total)} messages from {appName(chat.source)}
            {chat.from > 0 && `, ${shortDate(chat.from)} to ${shortDate(chat.to)}`}
          </p>
          {chat.people.length > 0 && <p className="small">{listNames(chat.people.map((p) => p.name))}</p>}
          {chat.expires && (
            <p>
              <Link href={`/chats/${id}/numbers`} className="more">
                See the numbers
              </Link>
            </p>
          )}
        </div>
      </div>

      {chat.expires && (
        <details>
          <summary>{chat.cut || chat.holes.length ? "Some of this chat may be missing" : "Add more messages"}</summary>
          <p>Add another export of this chat, newer or older. Only what isn’t here yet is added, and the next report reads all of it.</p>
          <More chat={chat} onAdded={load} />
        </details>
      )}

      {chat.reports.length > 0 && (
        <section className="chat-card">
          <ReportRows reports={chat.reports} />
        </section>
      )}

      {chat.expires ? (
        <Catalogue chat={chat} />
      ) : (
        <p>
          The messages have been deleted, as promised, so this chat can’t be read again. The reports stay.{" "}
          <Link href="/setup">Upload it again</Link> to ask for more.
        </p>
      )}

      <div className="page-end">
        {chat.expires && <p className="small">These messages are deleted {timeLeft(chat.expires)}. A new report gives them another week or so.</p>}
        <Sure
          ask="Delete this chat and every report about it? Links you’ve shared stop working. There’s no way back."
          yes="Delete it all"
          onYes={async () => {
            await backend.deleteChat(id);
            go("/chats", "replace");
          }}
        >
          Delete this chat and its reports
        </Sure>
      </div>
    </Page>
  );
}
