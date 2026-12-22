"use client";

import { useCallback, useEffect, useState } from "react";
import type { Opened } from "../engine/parse";
import { shortDate, thousands } from "../engine/stats";
import { KINDS, WRITERS, type WriterId } from "../engine/writers";
import { Problem, type ChatDetail } from "../shared";
import { useBackend, wordsFor } from "./backend";
import { Busy, Hand, Stamp, Trouble } from "./bits";
import { reportName, ReportRows, timeLeft } from "./Chats";
import { KIND_BIRDS } from "./Landing";
import { listNames } from "./Letter";
import { useNav } from "./nav";
import { Context, PickLanguage, PickWriter, rememberLanguage, usualLanguage } from "./OrderFields";
import { NothingHere } from "./ReportScreen";
import { Slot } from "./setup/GetFile";
import { appName } from "./setup/guides";
import { Page } from "./Shell";
import { Sure } from "./Sure";

/** One chat: what has been written about it, and the form for asking for more. */
export function ChatScreen({ id, ask = "", writer = "frank" }: { id: string; ask?: string; writer?: WriterId }) {
  const backend = useBackend();
  const { Link, go } = useNav();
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

  // Arriving from a report's "ask for another", the form is what they came for.
  const loaded = chat !== null;
  useEffect(() => {
    if (loaded && (ask || window.location.hash === "#ask")) document.getElementById("ask")?.scrollIntoView();
  }, [loaded, ask]);

  if (missing) return <NothingHere />;
  if (!chat) {
    return <Page className="narrow stack">{trouble ? <Trouble>{trouble}</Trouble> : <Busy>Finding that chat</Busy>}</Page>;
  }
  const busy = chat.reports.find((r) => r.status === "waiting" || r.status === "writing");
  return (
    <Page className="narrow stack">
      <div className="chat-title">
        <Stamp bird={KIND_BIRDS[chat.kind]} size={104} />
        <div>
          <h1>{chat.title}</h1>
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

      {chat.reports.length > 0 && (
        <section className="chat-card">
          <ReportRows reports={chat.reports} />
        </section>
      )}

      {chat.expires ? (
        <AskForm chat={chat} ask={ask} writer={writer} note={busy ? reportName(busy) : null} onAdded={load} />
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

function AskForm({ chat, ask, writer: given, note, onAdded }: { chat: ChatDetail; ask: string; writer: WriterId; note: string | null; onAdded: () => Promise<void> }) {
  const backend = useBackend();
  const { go } = useNav();
  const [question, setQuestion] = useState(ask);
  const [writer, setWriter] = useState(given);
  const [context, setContext] = useState("");
  const [language, setLanguage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [trouble, setTrouble] = useState("");
  const [added, setAdded] = useState("");

  const ideas = [
    ...chat.ideas.map((q) => ({ question: q, writer: given })),
    ...KINDS[chat.kind].questions.filter((q) => !chat.reports.some((r) => r.question === q.question)),
  ].slice(0, 4);

  const send = async () => {
    setSending(true);
    setTrouble("");
    const chosen = language ?? usualLanguage();
    rememberLanguage(chosen);
    try {
      go(`/r/${await backend.order(chat.id, { writer, language: chosen, question, context })}`);
    } catch (e) {
      setTrouble(wordsFor(e));
      setSending(false);
    }
  };
  const addNewer = async (opened: Opened) => {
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
    <section id="ask" className="ask">
      <h2>{chat.reports.length ? "Ask for another report" : "Ask for a report"}</h2>
      {note && <p className="small">{note}. You can ask for another one already.</p>}
      <div className="form">
        <div className="field">
          <label htmlFor="question">What do you want to know?</label>
          <textarea
            id="question"
            value={question}
            maxLength={500}
            placeholder="Leave it empty to get the whole picture"
            onChange={(e) => setQuestion(e.target.value)}
          />
          <ul className="questions">
            {ideas.map((i) => (
              <li key={i.question}>
                <button
                  type="button"
                  aria-pressed={question === i.question}
                  onClick={() => {
                    setQuestion(i.question);
                    setWriter(i.writer);
                  }}
                >
                  <Hand>{i.question}</Hand>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <PickWriter value={writer} onChange={setWriter} />
        <details>
          <summary>Tell {WRITERS[writer].name} something first, or change the language</summary>
          <div className="form">
            <Context value={context} onChange={setContext} writer={writer} />
            <PickLanguage value={language ?? (typeof navigator === "undefined" ? "English" : usualLanguage())} onChange={setLanguage} />
          </div>
        </details>
        <details>
          <summary>Add messages sent since {shortDate(chat.to)}</summary>
          <p>Export the chat again and choose the new file. Only what’s new is sent.</p>
          <Slot onOpened={(o) => void addNewer(o)} action="Choose the new export" many />
          {added && <p role="status">{added}</p>}
        </details>
      </div>
      {trouble && <Trouble>{trouble}</Trouble>}
      <div className="next">
        {sending ? (
          <Busy>Handing it over</Busy>
        ) : (
          <button type="button" className="btn" onClick={() => void send()}>
            Give it to {WRITERS[writer].name}
          </button>
        )}
      </div>
    </section>
  );
}
