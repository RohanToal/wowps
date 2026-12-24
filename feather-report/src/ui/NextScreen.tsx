"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { alwaysAsked, askedFor, FEWEST_CHATS, FOLLOW_UPS, MOST_CHATS, readAnswers, sayAnswer, sceneOf, suggestedWriter, unanswered, type FollowUpId } from "../engine/followups";
import { chatNames } from "../engine/material";
import { shortDate, thousands } from "../engine/stats";
import { WRITERS, type WriterId } from "../engine/writers";
import { Problem, type ChatDetail, type ChatSummary } from "../shared";
import { AskField, type Given } from "./Asks";
import { useBackend, useMe, wordsFor } from "./backend";
import { Busy, Stamp, Trouble } from "./bits";
import { questionsFor } from "./Catalogue";
import { useDraft, useSteps } from "./hooks";
import { KIND_BIRDS } from "./Landing";
import { LongRead } from "./LongRead";
import { More } from "./More";
import { useNav } from "./nav";
import { PickLanguage, PickWriter, rememberLanguage, usualLanguage } from "./OrderFields";
import { NothingHere } from "./ReportScreen";
import { appName } from "./setup/guides";
import { Page, Progress } from "./Shell";

type Step = "chats" | "own" | "side" | "more" | "order";
const STEPS: Step[] = ["own", "side", "more", "order"];

/** Ordering a follow-up: its own questions, what the chat doesn't show, anything to add to it, and who writes it. */
export function NextScreen({ id, about, ask = "", writer: given, also = [] }: {
  id: string;
  about: FollowUpId;
  /** Something to start from, like a question that a report ended with. */
  ask?: string;
  writer?: WriterId;
  /** Other chats to read together with this one. */
  also?: string[];
}) {
  const backend = useBackend();
  const { me } = useMe();
  const { go, Link } = useNav();
  const report = FOLLOW_UPS[about];
  const across = about === "across";
  const steps: Step[] = across ? ["chats", ...STEPS] : STEPS;
  const { step, from, to } = useSteps<Step>(steps[0]);

  const [chat, setChat] = useState<ChatDetail | null>(null);
  const [mine, setMine] = useState<ChatSummary[]>([]);
  const [picked, setPicked] = useDraft<string[]>("next chats", [...new Set([id, ...also])]);
  const [replies, setReplies] = useDraft<Record<string, Given>>("next answers", ask && report.takes ? { [report.takes]: { picks: [], words: ask } } : {});
  const [writer, setWriter] = useDraft<WriterId | null>("next writer", given ?? null);
  const [language, setLanguage] = useDraft<string | null>("next language", null);
  const [fresh, setFresh] = useState(false);
  const [sending, setSending] = useState(false);
  const [missing, setMissing] = useState(false);
  const [trouble, setTrouble] = useState("");

  const load = useCallback(
    () =>
      Promise.all([backend.getChat(id), across ? backend.listChats() : []]).then(
        ([detail, all]) => {
          setMine(all.filter((c) => c.expires));
          setChat(detail);
        },
        (e) => {
          if (e instanceof Problem && (e.status === 404 || e.status === 401)) setMissing(true);
          else setTrouble(wordsFor(e));
        },
      ),
    [backend, id, across],
  );
  useEffect(() => {
    void load();
  }, [load]);

  if (missing) return <NothingHere />;
  if (!chat) return <Page className="narrow stack">{trouble ? <Trouble>{trouble}</Trouble> : <Busy>Finding that chat</Busy>}</Page>;
  if (!chat.expires) {
    return (
      <Page className="narrow quiet-page">
        <Stamp bird="ostrich" size={130} />
        <h1>Those messages are gone</h1>
        <p className="lead">They were deleted, as promised, so this chat can’t be read again. Upload it once more and you can order any report about it.</p>
        <p className="actions">
          <Link href="/setup" className="btn">
            Upload it again
          </Link>
          <Link href={`/chats/${id}`} className="btn quiet">
            Back to the chat
          </Link>
        </p>
      </Page>
    );
  }

  const scene = sceneOf(chat, chat.reported);
  // In the order they were picked. The one this started from comes first.
  const reading = across ? picked.flatMap((c) => mine.find((m) => m.id === c) ?? []) : [chat];
  const pickable = { people: chat.people, me: chat.me, chats: chatNames(reading) };
  const own = report.asks(scene);
  const side = alwaysAsked(about, scene);
  const answers = readAnswers(
    Object.entries(replies).map(([ask, reply]) => ({ ask, ...reply })),
    [...own, ...side],
    pickable,
  );
  const usual = suggestedWriter(about, chat.reports.map((r) => r.writer));
  const hand = WRITERS[writer ?? usual];
  const here = across && reading.length < FEWEST_CHATS ? "chats" : step;

  // Someone who came back from the summary to change one thing returns to it, and doesn't walk through the rest again.
  const changing = from === "order" && here !== "order";
  const open = (next: Step) => {
    setTrouble("");
    to(next);
  };
  const onward = () => {
    if (!changing) return open(steps[steps.indexOf(here) + 1]);
    setTrouble("");
    window.history.back();
  };
  const next = (label = "Next", ready = true) => (
    <button type="button" className="btn" disabled={!ready} onClick={onward}>
      {changing ? "Done" : label}
    </button>
  );

  const fields = (asks: typeof own) =>
    asks.map((a) => (
      <AskField
        key={a.id}
        ask={a}
        value={replies[a.id]}
        pickable={pickable}
        ideas={a.id === "question" ? questionsFor(chat) : []}
        onChange={(reply) => {
          setTrouble("");
          setReplies((before) => ({ ...before, [a.id]: reply }));
        }}
      />
    ));
  const heading = (
    <div className="chat-title">
      <Stamp bird={report.bird} size={104} />
      <div>
        <h1>{report.name(scene)}</h1>
        <p>{report.what(scene)}</p>
      </div>
    </div>
  );
  const added = async () => {
    setFresh(true);
    await load();
  };

  const send = async () => {
    setSending(true);
    setTrouble("");
    const chosen = language ?? usualLanguage();
    rememberLanguage(chosen);
    try {
      go(`/r/${await backend.order(id, { writer: hand.id, language: chosen, about, answers, with: reading.slice(1).map((c) => c.id) })}`);
    } catch (e) {
      setTrouble(wordsFor(e));
      setSending(false);
    }
  };

  return (
    <Page foot={false} bare className="setup narrow">
      <Progress at={steps.indexOf(here) + 1} of={steps.length} />
      {!sending &&
        (here === steps[0] && !changing ? (
          <Link href={`/chats/${id}`} className="text-btn back">
            Back to {chat.title}
          </Link>
        ) : (
          <button type="button" className="text-btn back" onClick={() => window.history.back()}>
            Back
          </button>
        ))}

      {here === "chats" && (
        <>
          {heading}
          <fieldset className="pick-chats">
            <legend>Which chats?</legend>
            {mine.map((c) => {
              const on = picked.includes(c.id);
              return (
                <label key={c.id}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={c.id === id || (!on && reading.length >= MOST_CHATS)}
                    onChange={() => setPicked((before) => (on ? before.filter((p) => p !== c.id) : [...before, c.id]))}
                  />
                  <Stamp bird={KIND_BIRDS[c.kind]} size={60} />
                  <span>
                    <b>
                      <bdi>{c.title}</bdi>
                    </b>
                    <small>
                      {thousands(c.total)} messages from {appName(c.source)}
                    </small>
                  </span>
                </label>
              );
            })}
          </fieldset>
          <p className="small">
            {mine.length < FEWEST_CHATS
              ? "It takes at least two, and this is the only chat you have here. Add another one and it joins the list."
              : reading.length >= MOST_CHATS
                ? "Five is the most that can be read together."
                : "Pick two to five. This one is always in."}
          </p>
          <div className="next actions">
            {mine.length >= FEWEST_CHATS && next("Next", reading.length >= FEWEST_CHATS)}
            {reading.length < MOST_CHATS && (
              <Link
                href={`/setup?${new URLSearchParams({ into: id, also: reading.slice(1).map((c) => c.id).join(",") })}`}
                className={`btn${mine.length >= FEWEST_CHATS ? " quiet" : ""}`}
              >
                Add another chat
              </Link>
            )}
          </div>
        </>
      )}

      {here === "own" && (
        <>
          {heading}
          <div className="form">{fields(own)}</div>
          {trouble && <Trouble>{trouble}</Trouble>}
          <div className="next">
            <button
              type="button"
              className="btn"
              onClick={() => {
                const first = unanswered(own, answers);
                if (first) setTrouble(`This one can’t be written without an answer to “${first.question}”`);
                else onward();
              }}
            >
              {changing ? "Done" : "Next"}
            </button>
            <p className="small">{own.some((a) => a.needed) ? "Only the first one needs an answer." : "You can leave any of these empty."}</p>
          </div>
        </>
      )}

      {here === "side" && (
        <>
          <h1>Your side of it</h1>
          <p className="lead">
            Messages only show part of it. What you write here goes to whoever writes the report. Nobody else sees it, though it can shape what the report says.
          </p>
          <div className="form">
            {fields(side)}
            {chat.told.length > 0 && (
              <details>
                <summary>What you’ve told them before</summary>
                <ul className="points">
                  {chat.told.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
                <p className="small">This goes along too, so there’s no need to repeat it.</p>
              </details>
            )}
          </div>
          <div className="next">{next()}</div>
        </>
      )}

      {here === "more" && (
        <>
          <h1>Are there more messages?</h1>
          {across ? (
            <>
              <p className="lead">If any of these chats have moved on, or you have more of one, add the files here. Only what isn’t here yet is added.</p>
              <div className="form">
                {reading.map((c) => (
                  <MoreIn key={c.id} chat={c} onAdded={added} />
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="lead">
                These run from {shortDate(chat.from)} to {shortDate(chat.to)}. If there are newer ones by now, or you have an export that goes back further, add that file. Only what isn’t here yet is added.
              </p>
              <More chat={chat} onAdded={added} />
            </>
          )}
          <div className="next">{next(fresh ? "Next" : "Carry on without")}</div>
        </>
      )}

      {here === "order" && (
        <>
          <h1>Last thing</h1>
          <div className="form">
            <PickWriter value={hand.id} onChange={setWriter} note={`${WRITERS[usual].name} is the usual choice for this one, but any of them will do it.`} />
            <PickLanguage value={language ?? usualLanguage()} onChange={setLanguage} />
          </div>
          <section className="recap">
            <h2>What {hand.name} gets</h2>
            <dl>
              <Line name={about === "question" ? report.name(scene) : askedFor({ about, answers }, scene)} onChange={across ? () => open("chats") : undefined}>
                {across
                  ? reading.map((c, i) => `${pickable.chats[i]}, ${thousands(c.total)} messages`).join("; ")
                  : `${chat.title}, ${thousands(chat.total)} messages up to ${shortDate(chat.to)}`}
              </Line>
              {[...own, ...side].map((a) => {
                const answer = answers.find((b) => b.ask === a.id);
                return (
                  <Line key={a.id} name={a.question} onChange={() => open(own.includes(a) ? "own" : "side")}>
                    {answer ? <bdi>{sayAnswer(answer)}</bdi> : <i>No answer</i>}
                  </Line>
                );
              })}
              {chat.told.length > 0 && <Line name="From before">What you told earlier writers about this chat</Line>}
            </dl>
            <LongRead total={reading.reduce((n, c) => n + c.total, 0)} several={across} features={me?.features} />
          </section>
          {trouble && <Trouble>{trouble}</Trouble>}
          <div className="next">
            {sending ? (
              <Busy>Handing it over</Busy>
            ) : (
              <button type="button" className="btn" onClick={() => void send()}>
                Give it to {hand.name}
              </button>
            )}
          </div>
        </>
      )}
    </Page>
  );
}

function Line({ name, children, onChange }: { name: string; children: ReactNode; onChange?: () => void }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
      {onChange && (
        <dd>
          <button type="button" className="text-btn" aria-label={`Change: ${name}`} onClick={onChange}>
            Change
          </button>
        </dd>
      )}
    </div>
  );
}

/** One of several chats. Its people are only looked up when there is something to add. */
function MoreIn({ chat, onAdded }: { chat: ChatSummary; onAdded: () => Promise<void> }) {
  const backend = useBackend();
  const [detail, setDetail] = useState<ChatDetail | null>(null);
  const [trouble, setTrouble] = useState("");
  const look = () => backend.getChat(chat.id).then(setDetail, (e) => setTrouble(wordsFor(e)));
  return (
    <details onToggle={(e) => e.currentTarget.open && !detail && void look()}>
      <summary>{chat.title}</summary>
      {trouble && <Trouble>{trouble}</Trouble>}
      {detail ? (
        <>
          <p className="small">
            {thousands(detail.total)} messages from {shortDate(detail.from)} to {shortDate(detail.to)}.
          </p>
          <More
            chat={detail}
            onAdded={async () => {
              await look();
              await onAdded();
            }}
          />
        </>
      ) : (
        !trouble && <Busy>Looking it up</Busy>
      )}
    </details>
  );
}
