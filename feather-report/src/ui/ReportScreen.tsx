"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { BRAND } from "../brand";
import { FOLLOW_UP_IDS } from "../engine/followups";
import { asText, curly } from "../engine/markup";
import { clock, shortDate, thousands } from "../engine/stats";
import { WRITERS, type WriterId } from "../engine/writers";
import { Problem, type ChatDetail, type ReportView } from "../shared";
import { useBackend, useLinkTo, useMe, wordsFor } from "./backend";
import { Bird } from "./Bird";
import { Busy, Hand, Postmark, Stamp, Trouble } from "./bits";
import { FollowUpRows, nextHref, QuestionLinks, questionsFor, suggestionsFor } from "./Catalogue";
import { askedLine } from "./Chats";
import { goOnFrom, useCopy } from "./hooks";
import { Letter, listNames } from "./Letter";
import { LongRead } from "./LongRead";
import { useNav } from "./nav";
import { Page } from "./Shell";
import { Sure } from "./Sure";
import { Wire, type Stop } from "./Wire";

const SITTING_DOWN: Record<WriterId, string> = {
  frank: "Right. Let’s see.",
  margot: "Give me a moment with this.",
  bruce: "Okay. Show me.",
};

const LOOK_EVERY = 1300;

/** Only so much fits on the wire. */
const short = (text: string, most: number) => (text.length > most ? `${text.slice(0, most).trimEnd()}…` : text);

/** "9,120 messages between Nora and Eli", or "in" the names of the chats when there are several. */
const readFrom = ({ messageCount, people, chats }: ReportView) =>
  `${thousands(messageCount)} messages ${chats.length ? `in ${listNames(chats)}` : `between ${listNames(people)}`}`;

/** Who wrote it, and how much of the chat they read. It only says all of it when that is known. */
function bylineOf(view: ReportView): string {
  if (view.counted) return `Counted, not read: ${readFrom(view)}`;
  const { name } = WRITERS[view.writer];
  const read = view.doc?.read;
  if (!read) return `${name}, on ${readFrom(view)}`;
  const missed = read.missed.reduce((n, m) => n + m.count, 0);
  if (missed) return `${name}, on ${thousands(view.messageCount - missed)} of the ${readFrom(view)}`;
  return `${name}, on all ${readFrom(view)}${read.parts > 1 ? `, read in ${read.parts} parts` : ""}`;
}

export function NothingHere() {
  const { Link } = useNav();
  return (
    <Page className="narrow quiet-page">
      <Stamp bird="ostrich" size={130} />
      <h1>Nothing here</h1>
      <p className="lead">If someone sent you this address, they may have deleted the report or turned its link off. If it’s yours, open it in the browser you made it in.</p>
      <p className="actions">
        <Link href="/chats" className="btn">
          Your chats
        </Link>
        <Link href="/" className="btn quiet">
          Start page
        </Link>
      </p>
    </Page>
  );
}

/** One report, from the moment it is ordered to long after it is finished. */
export function ReportScreen({ id, first = null }: { id: string; first?: ReportView | null }) {
  const backend = useBackend();
  const [view, setView] = useState(first);
  const [missing, setMissing] = useState(false);
  const [lost, setLost] = useState(false);
  // Someone who waited gets to open the envelope. Someone who comes back later goes straight to the letter.
  const [opened, setOpened] = useState(first?.status === "done");

  const waiting = !view || view.status === "waiting" || view.status === "writing";
  useEffect(() => {
    if (!waiting || missing) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const look = async () => {
      try {
        const next = await backend.getReport(id);
        if (gone) return;
        failures = 0;
        setLost(false);
        if (next.status === "done" && next.counted) setOpened(true);
        setView((before) => {
          if (!before && next.status === "done") setOpened(true);
          return next;
        });
      } catch (e) {
        if (gone) return;
        if (e instanceof Problem && e.status === 404) return setMissing(true);
        if (++failures > 2) setLost(true);
      }
      timer = setTimeout(look, LOOK_EVERY * Math.min(1 + failures, 6));
    };
    timer = setTimeout(look, first ? LOOK_EVERY : 0);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [backend, id, waiting, missing, first]);

  const open = () => {
    flushSync(() => setOpened(true));
    window.scrollTo(0, 0);
    goOnFrom();
  };

  const ready = view?.status === "done" && !opened;
  useEffect(() => {
    if (!ready) return;
    const before = document.title;
    document.title = "It’s ready";
    return () => {
      document.title = before;
    };
  }, [ready]);

  if (missing) return <NothingHere />;
  if (!view) {
    return (
      <Page className="narrow quiet-page">
        <Busy>Looking for that report</Busy>
      </Page>
    );
  }
  if (view.status === "failed") return <Failed view={view} onRetried={() => setView({ ...view, status: "waiting", problem: null, doc: null, mutters: [] })} />;
  if (!view.doc || !opened) return <Reading view={view} lost={lost} onOpen={open} />;
  return <Finished view={view} onChange={setView} />;
}

function Reading({ view, lost, onOpen }: { view: ReportView; lost: boolean; onOpen: () => void }) {
  const { me } = useMe();
  const writer = WRITERS[view.writer];
  const names = view.people;
  const readable = (view.doc?.blocks.length ?? 0) > 2;
  const done = view.status === "done";
  const local = me?.features.local;
  const inParts = !done && view.progress;
  const writing = readable || (inParts && inParts.read >= view.messageCount);
  const stops: Stop[] = view.mutters.length
    ? view.mutters.map((m) => {
        const messages = m.messages.slice(-2);
        return {
          note: curly(m.note),
          said: messages.map((s) => ({
            who: names[s.who] ?? "",
            mine: s.who === view.me,
            text: short(s.text, messages.length > 1 ? 76 : 150),
            kind: s.kind,
            time: clock(s.at),
          })),
        };
      })
    : [{ said: [], note: SITTING_DOWN[view.writer] }];

  return (
    <Page className="reading" foot={false}>
      {done ? (
        <div className="envelope">
          <Stamp bird={writer.bird} size={88} />
          <Postmark top={BRAND.name} middle="Frank" bottom={writer.name === "Frank" ? "read it" : "& Co."} />
          <Hand>For {names[view.me] ?? "you"}</Hand>
        </div>
      ) : (
        // A new key when the first remark arrives, so the walk starts from it.
        <Wire key={view.mutters.length ? "notes" : "none"} stops={stops} bird={writer.bird} name={writer.name} live />
      )}
      <div className="narrow">
        <div aria-live="polite">
          <h1>{done ? "It’s finished" : writing ? `${writer.name} is writing` : `${writer.name} is reading`}</h1>
          <p className="lead">
            {done ? `${thousands(view.messageCount)} messages, read and written up.` : `${readFrom(view)}.`}
          </p>
        </div>
        {inParts && <HowFar view={view} />}
        {(readable || done) && (
          <p className="actions">
            <button type="button" className="btn" onClick={onOpen}>
              {done ? "Open it" : "Read what’s there so far"}
            </button>
          </p>
        )}
        {!done && (
          <p className="small">
            {local
              ? "Keep this page open until it’s done. You can look around in the meantime, and the report will be under Your chats."
              : "You can close this page. The report will be under Your chats when it’s done."}
            {local && inParts && " If it’s cut off, trying again goes on from the part it had reached."}
          </p>
        )}
        {lost && <Trouble>The connection dropped. We’re still trying, and nothing is lost.</Trouble>}
      </div>
    </Page>
  );
}

/** How much of a long chat has been read by now. */
function HowFar({ view }: { view: ReportView }) {
  const { read, until } = view.progress!;
  const total = view.messageCount;
  const all = read >= total;
  return (
    <div className="how-far">
      <progress value={read} max={total} aria-label="Messages read" />
      <p>
        <b>{all ? `All ${thousands(total)} messages have been read` : `${thousands(read)} of ${thousands(total)} messages read`}</b>
        {/* Several chats are read one after another, so a date would jump back. */}
        {!all && until > 0 && !view.chats.length && (
          <>
            , <span className="unbroken">up to {shortDate(until)}</span>
          </>
        )}
      </p>
      {!all && <p className="small">That’s too much to read in one go, so it’s read in parts from beginning to end. Nothing is skipped.</p>}
    </div>
  );
}

function Failed({ view, onRetried }: { view: ReportView; onRetried: () => void }) {
  const backend = useBackend();
  const { Link } = useNav();
  const [trouble, setTrouble] = useState("");
  const read = view.progress?.read ?? 0;
  const retry = async () => {
    setTrouble("");
    try {
      await backend.retry(view.id);
      onRetried();
    } catch (e) {
      setTrouble(wordsFor(e));
    }
  };
  return (
    <Page className="narrow quiet-page">
      <Stamp bird={WRITERS[view.writer].bird} size={130} />
      <h1>No report this time</h1>
      <p className="lead">{view.problem && curly(view.problem)}</p>
      {read > 0 && !view.chatGone && (
        <p>
          {read < view.messageCount
            ? `${thousands(read)} of ${thousands(view.messageCount)} messages had been read by then. Trying again goes on from there.`
            : "All the messages had been read by then. Trying again goes straight on to the writing."}
        </p>
      )}
      {trouble && <Trouble>{trouble}</Trouble>}
      {view.mine && (
        <p className="actions">
          {!view.chatGone && (
            <button type="button" className="btn" onClick={() => void retry()}>
              Try again
            </button>
          )}
          <Link href={`/chats/${view.chatIds[0]}`} className="btn quiet">
            Back to the chat
          </Link>
        </p>
      )}
    </Page>
  );
}

function Finished({ view, onChange }: { view: ReportView; onChange: (view: ReportView) => void }) {
  const { Link } = useNav();
  const writer = WRITERS[view.writer];
  const writing = view.status !== "done";
  return (
    <Page className="report-page">
      <div className="narrow">
        {view.mine && view.asked && (
          <p className="asked">
            {view.about === "question" && "You asked: "}
            <bdi>{askedLine(view)}</bdi>
          </p>
        )}
        {!writing && view.mine && <NotAllOfIt view={view} />}
        <Letter doc={view.doc!} writer={view.writer} date={view.created} byline={bylineOf(view)}>
          {writing && (
            <p className="busy still" role="status">
              <Bird name={writer.bird} size={64} className="pecks" />
              <span>{writer.name} is still writing</span>
            </p>
          )}
        </Letter>
        {!writing && view.mine && (view.unsafe ? <AfterUnsafe view={view} onChange={onChange} /> : <After view={view} onChange={onChange} />)}
        {!view.mine && (
          <section className="after invite">
            <Stamp bird="pigeon" size={110} />
            <div>
              <h2>He reads anyone’s</h2>
              <p>Someone shared this report with you. Frank can write one about a chat of yours.</p>
              <Link href="/setup" className="btn">
                Show Frank a chat
              </Link>
            </div>
          </section>
        )}
      </div>
    </Page>
  );
}

/** Reports from before long chats were read in full don't say what they skipped. Chats shorter than this always fitted. */
const ALWAYS_FITTED = 1000;

/** Says so when a report was written without some of the messages, with a way to have them all read. */
function NotAllOfIt({ view }: { view: ReportView }) {
  const backend = useBackend();
  const { me } = useMe();
  const { go } = useNav();
  const [asking, setAsking] = useState(false);
  const [trouble, setTrouble] = useState("");
  const read = view.doc!.read;
  if (view.counted || (read ? !read.missed.length : view.messageCount <= ALWAYS_FITTED)) return null;
  const again = async () => {
    setAsking(true);
    setTrouble("");
    try {
      go(`/r/${await backend.again(view.id)}`);
    } catch (e) {
      setTrouble(wordsFor(e));
      setAsking(false);
    }
  };
  return (
    <section className="heads-up">
      {read ? (
        <p>
          Claude declined to read some of it: {listNames(read.missed.map((m) => `${thousands(m.count)} messages from ${shortDate(m.from)} to ${shortDate(m.to)}`))}. Nothing in this
          report comes from those.
        </p>
      ) : (
        <p>This was written before long chats were read in full, so some messages may have been skipped. It should have said so.</p>
      )}
      {!view.chatGone && (
        <>
          {read ? (
            <p>
              A second try sometimes goes differently. It reads all of the chat again{me?.features.local && ", and uses as much of your Claude plan as the first time"}.
            </p>
          ) : (
            <LongRead total={view.messageCount} several={view.chats.length > 0} features={me?.features} />
          )}
          {trouble && <Trouble>{trouble}</Trouble>}
          <p className="actions">
            <button type="button" className="btn small" disabled={asking} onClick={() => void again()}>
              {read ? "Try all of it again" : "Have every message read"}
            </button>
          </p>
          <p className="small">That makes a new report, and you keep this one.</p>
        </>
      )}
    </section>
  );
}

/** Nothing more to order, and nothing playful. What matters now is who else could find this. */
function AfterUnsafe({ view, onChange }: { view: ReportView; onChange: (view: ReportView) => void }) {
  const { Link } = useNav();
  return (
    <>
      <section className="after">
        <h2>If someone else uses this device</h2>
        <p>This report is under Your chats in this browser, and they could open it there. You can delete it now, with the answers you gave. Nobody is told.</p>
        <DeleteReport view={view} />
      </section>
      <Share view={view} onChange={onChange} />
      <p className="page-end">
        <Link href={`/chats/${view.chatIds[0]}`} className="more">
          Back to the chat
        </Link>
      </p>
    </>
  );
}

function DeleteReport({ view }: { view: ReportView }) {
  const backend = useBackend();
  const { go } = useNav();
  return (
    <Sure
      ask="Delete this report? There’s no way to get it back."
      yes="Delete the report"
      onYes={async () => {
        await backend.deleteReport(view.id);
        go(`/chats/${view.chatIds[0]}`, "replace");
      }}
    >
      Delete this report
    </Sure>
  );
}

function After({ view, onChange }: { view: ReportView; onChange: (view: ReportView) => void }) {
  const backend = useBackend();
  const { Link } = useNav();
  const [home, ...others] = view.chatIds;
  const [chat, setChat] = useState<ChatDetail | null>(null);
  useEffect(() => {
    // Only to know what they haven't had yet. Without it there is still the link to all of them.
    if (!view.chatGone) void backend.getChat(home).then(setChat, () => {});
  }, [backend, home, view.chatGone]);
  // What this report left open comes first. Questions from across several chats are asked of the same ones.
  const questions = [...new Set([...(view.doc?.next ?? []), ...(chat && !others.length ? questionsFor(chat) : [])])].slice(0, 3);
  const ask = (question: string) =>
    others.length
      ? nextHref(home, "across", { ask: question, with: others.join(","), writer: view.writer })
      : nextHref(home, "question", { ask: question, writer: view.writer });
  return (
    <>
      <Share view={view} onChange={onChange} />
      <section className="after">
        <h2>What next?</h2>
        {view.chatGone ? (
          <p>
            {others.length ? "Some of the messages have" : "The messages have"} been deleted, as promised, so {others.length ? "these chats" : "this chat"} can’t be read again.{" "}
            <Link href="/setup">Upload {others.length ? "them" : "it"} again</Link> to ask for more.
          </p>
        ) : (
          <>
            {chat && (chat.cut || chat.holes.length > 0) && (
              <p>
                The file this chat came from may not have all of it. <Link href={`/chats/${home}`}>See what seems to be missing</Link>
              </p>
            )}
            {questions.length > 0 && <QuestionLinks questions={questions} href={ask} />}
            {chat && <FollowUpRows chat={chat} ids={suggestionsFor(chat)} />}
            <p className="actions">
              <Link href={`/chats/${home}#next`} className="btn">
                Choose from all {FOLLOW_UP_IDS.length}
              </Link>
              <Link href={`/chats/${home}/numbers`} className="btn quiet">
                See all the numbers
              </Link>
            </p>
          </>
        )}
      </section>
      <div className="page-end">
        <DeleteReport view={view} />
      </div>
    </>
  );
}

/** Opens the browser's print window, which can also save a PDF. The file gets the report's name. */
function printReport(title: string) {
  const before = document.title;
  window.addEventListener("afterprint", () => (document.title = before), { once: true });
  document.title = title;
  window.print();
}

function Share({ view, onChange }: { view: ReportView; onChange: (view: ReportView) => void }) {
  const backend = useBackend();
  const { me } = useMe();
  const [copiedLink, copyLink] = useCopy();
  const [copiedText, copyText] = useCopy();
  const [trouble, setTrouble] = useState("");
  const link = useLinkTo(view.id);
  const others = view.people.length - 1;

  const share = async (shared: boolean) => {
    setTrouble("");
    try {
      await backend.share(view.id, shared);
      onChange({ ...view, shared });
      if (shared) await copyLink(link);
    } catch (e) {
      setTrouble(wordsFor(e));
    }
  };
  return (
    <section className="after share">
      <h2>{view.shared ? "Anyone with the link can read this" : "Only you can read this"}</h2>
      {backend.linkTo && !view.shared && (
        <p>
          {view.chats.length
            ? `It quotes people from ${view.chats.length} different chats. Think about whether they’d mind, and whether they should read about each other, before you pass it on.`
            : `It quotes ${others === 1 ? "someone else’s words" : "other people’s words"} as well as yours. Think about whether they’d mind before you pass it on.`}
          {view.about && " Nobody is shown what you asked for or how you answered the questions, but the report may mention it."}
        </p>
      )}
      {view.shared && link && (
        <p className="copy-line">
          <code>{link}</code>
          <button type="button" className="text-btn" onClick={() => void copyLink(link)}>
            {copiedLink ? "Copied" : "Copy"}
          </button>
        </p>
      )}
      {trouble && <Trouble>{trouble}</Trouble>}
      <p className="actions">
        {backend.linkTo && !view.shared && (
          <button type="button" className="btn" onClick={() => void share(true)}>
            Make a link
          </button>
        )}
        {view.shared && (
          <button type="button" className="btn quiet" onClick={() => void share(false)}>
            Turn the link off
          </button>
        )}
        <button type="button" className="btn quiet" onClick={() => void copyText(asText(view.doc!, `${WRITERS[view.writer].name}, ${BRAND.name}`))}>
          {copiedText ? "Copied" : "Copy it as text"}
        </button>
        {/* The preview's page may not print. A file about being hurt shouldn't lie around on a shared device. */}
        {me && !me.features.local && !view.unsafe && (
          <button type="button" className="btn quiet" onClick={() => printReport(view.doc!.title)}>
            Print or save as PDF
          </button>
        )}
      </p>
    </section>
  );
}
