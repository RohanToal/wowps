"use client";

import { useEffect, useState } from "react";
import { MIN_MESSAGES, type Conversation, type Opened } from "../../engine/parse";
import { buildChat, listPeople, type Draft } from "../../engine/people";
import type { Sample } from "../../engine/samples";
import { thousands } from "../../engine/stats";
import type { ChatKind, ParsedChat, Source } from "../../engine/types";
import { WRITERS, type WriterId } from "../../engine/writers";
import { Conversations } from "../AnotherExport";
import { useBackend, useMe, wordsFor } from "../backend";
import { Busy, Trouble } from "../bits";
import { nextHref } from "../Catalogue";
import { goOnFrom, useDraft, useSteps } from "../hooks";
import { KindStamps } from "../Landing";
import { listNames } from "../Letter";
import { Login } from "../Login";
import { LongRead } from "../LongRead";
import { useNav } from "../nav";
import { Context, PickLanguage, PickWriter, rememberLanguage, usualLanguage } from "../OrderFields";
import { Page, Progress } from "../Shell";
import { APPS } from "./guides";
import { GetFile } from "./GetFile";
import { MoreOfIt, type Grown } from "./MoreOfIt";
import { Held, People } from "./People";

const STEPS = ["kind", "app", "file", "pick", "people", "order", "email"] as const;
/** Looking for more of a chat is a detour, and comes back to the people in it. */
type Step = (typeof STEPS)[number] | "more";

/** What is known about the chat so far. */
interface Taken {
  parsed: ParsedChat;
  people: Draft[];
  me: Draft | null;
  /** Which of the conversations in the file it's made of. */
  ids: string[];
  /** Files that couldn't be used. */
  leftOut: string[];
  sample?: boolean;
  /** How it was before more of it was added, and how many messages that was. */
  before?: Taken;
  added?: number;
}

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
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [taken, setTaken] = useState<Taken | null>(null);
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

  const change = (next: Taken) => {
    setTaken(next);
    setSaved(null);
  };
  const start = (parsed: ParsedChat, { me = parsed.me, ...rest }: { me?: string; ids?: string[]; leftOut?: string[]; sample?: boolean } = {}) => {
    const people = listPeople(parsed);
    change({ parsed, people, me: people.find((p) => p.name === me) ?? null, ids: [], leftOut: [], ...rest });
    setLanguage(usualLanguage());
    to("people");
  };
  const opened = (result: Opened) => {
    setLeftOut(result.leftOut);
    setConversations(result.type === "choose" ? result.conversations : null);
    if (result.type === "chat") start(result.chat, { leftOut: result.leftOut });
    else to("pick");
  };
  const takeSample = async (sample: Sample) => {
    const { parseWhatsApp } = await import("../../engine/parse/whatsapp");
    setKind(sample.kind);
    setConversations(null);
    start(parseWhatsApp(sample.file, sample.fileName), { me: sample.me, sample: true });
  };
  const addMore = (grown: Grown, id?: string) => {
    if (!taken) return;
    const { parsed, people, added } = grown;
    const me = people.find((p) => taken.me?.aliases.some((alias) => p.aliases.includes(alias))) ?? null;
    change({ ...taken, parsed, people, me, ids: id ? [...taken.ids, id] : taken.ids, before: taken, added });
    window.history.back();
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
    if (!taken?.me || sending) return;
    const { parsed, people, me } = taken;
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
  const here: Step = (["people", "more", "order", "email"].includes(step) && !taken) || (step === "pick" && !conversations) ? first : step;
  const askEmail = visitor?.features.mail && !visitor.email;
  const total = taken?.parsed.messages.length ?? 0;
  const carrying = <Busy>Carrying {thousands(total)} messages over</Busy>;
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
      <Progress at={STEPS.indexOf(here === "more" ? "people" : here) + 1} of={STEPS.length} />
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

      {here === "pick" && conversations && (
        <>
          <h1>Which conversation?</h1>
          <p className="lead">Only the one you pick is sent. Any with fewer than {MIN_MESSAGES} messages are left out of this list.</p>
          {leftOut.length > 0 && <p className="small">No chat could be read in {listNames(leftOut)}.</p>}
          <Conversations list={conversations} onPick={(chat, id) => start(chat, { ids: [id], leftOut })} />
        </>
      )}

      {here === "people" && taken && (
        <People
          held={
            <Held parsed={taken.parsed} leftOut={taken.leftOut} onMore={taken.sample ? undefined : () => to("more")}>
              {taken.before && (
                <p role="status">
                  That includes the {thousands(taken.added ?? 0)} you’ve just added.{" "}
                  <button
                    type="button"
                    className="text-btn"
                    onClick={() => {
                      change(taken.before!);
                      goOnFrom();
                    }}
                  >
                    Take them out again
                  </button>
                </p>
              )}
            </Held>
          }
          parsed={taken.parsed}
          people={taken.people}
          me={taken.me}
          onChange={(people, me) => change({ ...taken, people, me })}
          onDone={() => to("order")}
        />
      )}

      {here === "more" && taken && (
        <MoreOfIt parsed={taken.parsed} people={taken.people} others={(conversations ?? []).filter((c) => !taken.ids.includes(c.id))} onAdded={addMore} />
      )}

      {here === "order" && taken && into && (
        <>
          <h1>Ready to add it</h1>
          <p className="lead">
            {thousands(total)} messages between {listNames(taken.people.map((p) => p.name))}. Next you pick which chats are read together.
          </p>
          {trouble && <Trouble>{trouble}</Trouble>}
          <div className="next">
            {sending ? (
              carrying
            ) : (
              <button type="button" className="btn" onClick={() => void send()}>
                Add this chat
              </button>
            )}
            {terms}
          </div>
        </>
      )}

      {here === "order" && taken && !into && (
        <>
          <h1>Last thing</h1>
          <div className="form">
            <PickWriter value={writer} onChange={setWriter} />
            <Context value={context} onChange={setContext} writer={writer} />
            <PickLanguage value={language} onChange={setLanguage} />
            <LongRead total={total} features={visitor?.features} />
          </div>
          {trouble && <Trouble>{trouble}</Trouble>}
          <div className="next">
            {sending ? (
              carrying
            ) : (
              <button type="button" className="btn" onClick={() => (askEmail ? to("email") : void send())}>
                {askEmail ? "Next" : `Give it to ${WRITERS[writer].name}`}
              </button>
            )}
            {terms}
          </div>
        </>
      )}

      {here === "email" && taken && (
        <>
          <h1>Where should it go?</h1>
          <p className="lead">Leave an email and we’ll write when the report is done. It also gets you back to your chats from another device.</p>
          {sending ? (
            carrying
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
