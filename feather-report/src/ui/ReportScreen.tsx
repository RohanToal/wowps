"use client";

import { useEffect, useState } from "react";
import { BRAND } from "../brand";
import { asText, curly } from "../engine/markup";
import { clock, thousands } from "../engine/stats";
import { WRITERS, type WriterId } from "../engine/writers";
import { Problem, type ReportView } from "../shared";
import { useBackend, useLinkTo, wordsFor } from "./backend";
import { Bird } from "./Bird";
import { Busy, Hand, Postmark, Stamp, Trouble } from "./bits";
import { useCopy } from "./hooks";
import { Letter, listNames } from "./Letter";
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
  if (!view.doc || !opened) return <Reading view={view} lost={lost} onOpen={() => { setOpened(true); window.scrollTo(0, 0); }} />;
  return <Finished view={view} onChange={setView} />;
}

function Reading({ view, lost, onOpen }: { view: ReportView; lost: boolean; onOpen: () => void }) {
  const writer = WRITERS[view.writer];
  const names = view.people;
  const readable = (view.doc?.blocks.length ?? 0) > 2;
  const done = view.status === "done";
  const stops: Stop[] = view.mutters.length
    ? view.mutters.map((m) => {
        const messages = m.messages.slice(-2);
        return {
          note: curly(m.note),
          said: messages.map((s) => ({
            who: names[s.who] ?? "",
            mine: s.who === view.doc?.me,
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
          <Hand>For {view.doc?.people[view.doc.me]?.name ?? "you"}</Hand>
        </div>
      ) : (
        // A new key when the first remark arrives, so the walk starts from it.
        <Wire key={view.mutters.length ? "notes" : "none"} stops={stops} bird={writer.bird} name={writer.name} live />
      )}
      <div className="narrow">
        <h1>{done ? "It’s finished" : readable ? `${writer.name} is writing` : `${writer.name} is reading`}</h1>
        <p className="lead">
          {done ? `${thousands(view.messageCount)} messages, read and written up.` : `${thousands(view.messageCount)} messages between ${listNames(names)}.`}
        </p>
        {(readable || done) && (
          <p className="actions">
            <button type="button" className="btn" onClick={onOpen}>
              {done ? "Open it" : "Read what’s there so far"}
            </button>
          </p>
        )}
        {!done && <p className="small">You can close this page. The report will be under Your chats when it’s done.</p>}
        {lost && <Trouble>The connection dropped. We’re still trying, and nothing is lost.</Trouble>}
      </div>
    </Page>
  );
}

function Failed({ view, onRetried }: { view: ReportView; onRetried: () => void }) {
  const backend = useBackend();
  const { Link } = useNav();
  const [trouble, setTrouble] = useState("");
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
      {trouble && <Trouble>{trouble}</Trouble>}
      {view.mine && (
        <p className="actions">
          {!view.chatGone && (
            <button type="button" className="btn" onClick={() => void retry()}>
              Try again
            </button>
          )}
          <Link href={`/chats/${view.chatId}`} className="btn quiet">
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
  const doc = view.doc!;
  const writing = view.status !== "done";
  return (
    <Page className="report-page">
      <div className="narrow">
        {view.mine && view.question && <p className="asked">You asked: “{view.question}”</p>}
        <Letter
          doc={doc}
          writer={view.writer}
          date={view.created}
          byline={
            view.counted
              ? `Counted, not read: ${thousands(view.messageCount)} messages between ${listNames(view.people)}`
              : `${writer.name}, on ${thousands(view.messageCount)} messages between ${listNames(view.people)}`
          }
        >
          {writing && (
            <p className="busy still" role="status">
              <Bird name={writer.bird} size={64} className="pecks" />
              <span>{writer.name} is still writing</span>
            </p>
          )}
        </Letter>
        {!writing && view.mine && <After view={view} onChange={onChange} />}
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

function After({ view, onChange }: { view: ReportView; onChange: (view: ReportView) => void }) {
  const backend = useBackend();
  const { Link, go } = useNav();
  const next = view.doc?.next ?? [];
  const ask = (question?: string) => `/chats/${view.chatId}${question ? `?ask=${encodeURIComponent(question)}&writer=${view.writer}` : ""}#ask`;
  return (
    <>
      <Share view={view} onChange={onChange} />
      <section className="after">
        <h2>Ask for another</h2>
        {view.chatGone ? (
          <p>
            The messages have been deleted, as promised, so this chat can’t be read again. <Link href="/setup">Upload it again</Link> to ask for more.
          </p>
        ) : (
          <>
            {next.length > 0 && (
              <ul className="questions">
                {next.map((q) => (
                  <li key={q}>
                    <Link href={ask(q)}>
                      <Hand>{q}</Hand>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="actions">
              <Link href={ask()} className="btn">
                Ask something else
              </Link>
              <Link href={`/chats/${view.chatId}/numbers`} className="btn quiet">
                See all the numbers
              </Link>
            </p>
          </>
        )}
      </section>
      <p className="page-end">
        <Sure
          ask="Delete this report? There’s no way to get it back."
          yes="Delete the report"
          onYes={async () => {
            await backend.deleteReport(view.id);
            go(`/chats/${view.chatId}`, "replace");
          }}
        >
          Delete this report
        </Sure>
      </p>
    </>
  );
}

function Share({ view, onChange }: { view: ReportView; onChange: (view: ReportView) => void }) {
  const backend = useBackend();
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
          It quotes {others === 1 ? "someone else’s words" : "other people’s words"} as well as yours. Think about whether they’d mind before you pass it on.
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
      </p>
    </section>
  );
}
