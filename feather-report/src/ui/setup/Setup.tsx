"use client";

import { useEffect, useState } from "react";
import type { Conversation, Opened } from "../../engine/parse";
import { checked } from "../../engine/parse";
import { buildChat, listPeople, type Draft } from "../../engine/people";
import type { Sample } from "../../engine/samples";
import { shortDate, thousands } from "../../engine/stats";
import type { ChatKind, ParsedChat, Source } from "../../engine/types";
import { WRITERS, type WriterId } from "../../engine/writers";
import { useBackend, useMe, wordsFor } from "../backend";
import { Busy, Trouble } from "../bits";
import { nextHref } from "../Catalogue";
import { useDraft, useSteps } from "../hooks";
import { KindStamps } from "../Landing";
import { listNames } from "../Letter";
import { Login } from "../Login";
import { useNav } from "../nav";
import { Context, PickLanguage, PickWriter, rememberLanguage, usualLanguage } from "../OrderFields";
import { Page, Progress } from "../Shell";
import { APPS } from "./guides";
import { GetFile } from "./GetFile";
import { People } from "./People";

const STEPS = ["kind", "app", "file", "pick", "people", "order", "email"] as const;
type Step = (typeof STEPS)[number];

/** From "what is this?" to an ordered report. Nothing is sent until the last button. */
export function Setup({ kind: given, sample: slug, into, also = [] }: {
  kind?: ChatKind;
  sample?: string;
  /** A chat this one will be read together with. No report is ordered then: it goes back to the list of chats to pick from. */
  into?: string;
  /** Others that were already picked. */
  also?: string[];
}) {
  const backend = useBackend();
  const { me: visitor } = useMe();
  const { go, Link } = useNav();

  const first: Step = given ? "app" : "kind";
  const { step, to: open } = useSteps<Step>(first);
  const [kind, setKind] = useState<ChatKind>(given ?? "other");
  const [source, setSource] = useState<Source>("whatsapp");
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [parsed, setParsed] = useState<ParsedChat | null>(null);
  const [people, setPeople] = useState<Draft[]>([]);
  const [me, setMe] = useState<Draft | null>(null);
  const [writer, setWriter] = useDraft<WriterId>("setup writer", "frank");
  const [language, setLanguage] = useState("English");
  const [context, setContext] = useDraft("setup context", "");
  const [saved, setSaved] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [trouble, setTrouble] = useState("");

  const to = (next: Step) => {
    setTrouble("");
    open(next);
  };

  const start = (chat: ParsedChat, myName = chat.me) => {
    const list = listPeople(chat);
    setParsed(chat);
    setPeople(list);
    setMe(list.find((p) => p.name === myName) ?? null);
    setSaved(null);
    setLanguage(usualLanguage());
    to("people");
  };
  const opened = (result: Opened) => {
    if (result.type === "chat") return start(result.chat);
    setConversations(result.conversations);
    to("pick");
  };
  const takeSample = async (sample: Sample) => {
    const { parseWhatsApp } = await import("../../engine/parse/whatsapp");
    setKind(sample.kind);
    start(parseWhatsApp(sample.file, sample.fileName), sample.me);
  };

  useEffect(() => {
    if (!slug) return;
    let gone = false;
    void import("../../engine/samples").then(({ findSample }) => {
      const sample = findSample(slug);
      if (sample && !gone) void takeSample(sample);
    });
    return () => {
      gone = true;
    };
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const send = async () => {
    if (!parsed || !me || sending) return;
    setSending(true);
    setTrouble("");
    try {
      rememberLanguage(language);
      // If ordering fails after the upload, trying again doesn't upload twice.
      const chat = saved ?? (await backend.saveChat(buildChat(parsed, people, me, kind)));
      setSaved(chat);
      if (into) return go(nextHref(into, "across", { with: [...also, chat].join(",") }));
      go(`/r/${await backend.order(chat, { writer, language, context })}`);
    } catch (e) {
      setTrouble(wordsFor(e));
      setSending(false);
    }
  };

  // Coming back to a step whose data is gone, after a reload for example, starts over.
  const here: Step = (step === "people" || step === "order" || step === "email") && !parsed ? first : step === "pick" && !conversations ? first : step;
  const askEmail = visitor?.features.mail && !visitor.email;
  const terms = (
    <p className="small">
      Only send a chat you’re part of.{" "}
      {!visitor || visitor.features.ai
        ? visitor?.features.local
          ? "Names, times and text go to Claude, the AI that does the reading, through your own Claude account. They’re kept in this browser and nowhere else."
          : "Names, times and text go to this site and to Claude, the AI that does the reading."
        : "No AI is connected to this copy of the site, so you’ll get a report made by counting. Names, times and text go no further than here."}{" "}
      <Link href="/privacy">What happens to them</Link>
    </p>
  );

  return (
    <Page foot={false} bare className="setup narrow">
      <Progress at={STEPS.indexOf(here) + 1} of={STEPS.length} />
      {here !== first && !sending && (
        <button type="button" className="text-btn back" onClick={() => window.history.back()}>
          Back
        </button>
      )}

      {here === "kind" && (
        <>
          <h1>What kind of chat is it?</h1>
          <KindStamps
            onPick={(k) => {
              setKind(k);
              to("app");
            }}
          />
        </>
      )}

      {here === "app" && (
        <>
          <h1>Where is it?</h1>
          <ul className="apps">
            {APPS.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSource(a.id);
                    to("file");
                  }}
                >
                  <svg viewBox="0 0 44 34" width="44" height="34" aria-hidden>
                    <rect x="1" y="1" width="42" height="32" rx="5" fill={a.colour} />
                    <path d="M4 5 L22 20 L40 5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {a.name}
                </button>
              </li>
            ))}
          </ul>
          <details className="elsewhere">
            <summary>It’s somewhere else</summary>
            <p>
              Any text file works if every message is on a line like this one. Pick WhatsApp and choose that file.
            </p>
            <code>24/12/2026, 19:34 - Tobes: 5 mins</code>
          </details>
        </>
      )}

      {here === "file" && <GetFile key={source} source={source} onOpened={opened} onSample={(s) => void takeSample(s)} />}

      {here === "pick" && conversations && <PickChat conversations={conversations} onPick={start} />}

      {here === "people" && parsed && (
        <People
          parsed={parsed}
          people={people}
          me={me}
          onChange={(next, mine) => {
            setPeople(next);
            setMe(mine);
            setSaved(null);
          }}
          onDone={() => to("order")}
        />
      )}

      {here === "order" && parsed && into && (
        <>
          <h1>Ready to add it</h1>
          <p className="lead">
            {thousands(parsed.messages.length)} messages between {listNames(people.map((p) => p.name))}. Next you pick which chats are read together.
          </p>
          {trouble && <Trouble>{trouble}</Trouble>}
          <div className="next">
            {sending ? (
              <Busy>Carrying {thousands(parsed.messages.length)} messages over</Busy>
            ) : (
              <button type="button" className="btn" onClick={() => void send()}>
                Add this chat
              </button>
            )}
            {terms}
          </div>
        </>
      )}

      {here === "order" && parsed && !into && (
        <>
          <h1>Last thing</h1>
          <div className="form">
            <PickWriter value={writer} onChange={setWriter} />
            <Context value={context} onChange={setContext} writer={writer} />
            <PickLanguage value={language} onChange={setLanguage} />
          </div>
          {trouble && <Trouble>{trouble}</Trouble>}
          <div className="next">
            {sending ? (
              <Busy>Carrying {thousands(parsed.messages.length)} messages over</Busy>
            ) : (
              <button type="button" className="btn" onClick={() => (askEmail ? to("email") : void send())}>
                {askEmail ? "Next" : `Give it to ${WRITERS[writer].name}`}
              </button>
            )}
            {terms}
          </div>
        </>
      )}

      {here === "email" && parsed && (
        <>
          <h1>Where should it go?</h1>
          <p className="lead">Leave an email and we’ll write when the report is done. It also gets you back to your chats from another device.</p>
          {sending ? (
            <Busy>Carrying {thousands(parsed.messages.length)} messages over</Busy>
          ) : (
            <>
              <Login onDone={() => void send()} />
              {trouble && <Trouble>{trouble}</Trouble>}
              <p className="next">
                <button type="button" className="text-btn" onClick={() => void send()}>
                  Skip this, I’ll wait here
                </button>
              </p>
            </>
          )}
        </>
      )}
    </Page>
  );
}

function PickChat({ conversations, onPick }: { conversations: Conversation[]; onPick: (chat: ParsedChat) => void }) {
  const [find, setFind] = useState("");
  const [opening, setOpening] = useState<string | null>(null);
  const [trouble, setTrouble] = useState("");
  const needle = find.trim().toLowerCase();
  const found = needle ? conversations.filter((c) => c.title.toLowerCase().includes(needle)) : conversations;

  const open = async (c: Conversation) => {
    setOpening(c.id);
    setTrouble("");
    try {
      onPick(checked(await c.open()));
    } catch (e) {
      setTrouble(e instanceof Error && e.name === "ImportError" ? e.message : wordsFor(e));
    }
    setOpening(null);
  };

  return (
    <>
      <h1>Which conversation?</h1>
      <p className="lead">Only the one you pick is sent.</p>
      {conversations.length > 8 && (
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
              <span className="small">{opening === c.id ? "Opening it" : `${thousands(c.count)} messages, last one ${shortDate(c.last)}`}</span>
            </button>
          </li>
        ))}
      </ul>
      {found.length === 0 && <p>No conversation by that name.</p>}
      {found.length > 80 && <p className="small">And {found.length - 80} more. Search by name to find them.</p>}
    </>
  );
}
