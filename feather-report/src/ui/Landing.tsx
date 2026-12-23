"use client";

import { FOLLOW_UP_IDS, FOLLOW_UPS } from "../engine/followups";
import type { ReportDoc } from "../engine/markup";
import { KIND_ORDER, KINDS, WRITERS, type WriterId } from "../engine/writers";
import type { ChatKind } from "../engine/types";
import type { Features } from "../shared";
import { Bird, type BirdName } from "./Bird";
import { Hand, Stamp } from "./bits";
import { Letter, listNames } from "./Letter";
import { useNav } from "./nav";
import { Postbox } from "./Postbox";
import { Page } from "./Shell";
import { Wire, type Stop } from "./Wire";

const OVERHEARD: Stop[] = [
  { said: [{ who: "Tobes", mine: false, text: "5 mins", time: "19:34" }], note: "He’s in the bath." },
  {
    said: [
      { who: "Priya", mine: true, text: "are you annoyed with me", time: "21:12" },
      { who: "Sam", mine: false, text: "no I'm fine", time: "23:40" },
    ],
    note: "That took two and a half hours to type.",
  },
  {
    said: [
      { who: "Jonas", mine: false, text: "we NEED to hang out soon!!", time: "March" },
      { who: "You", mine: true, text: "yes!! soon", time: "March" },
    ],
    note: "It’s December.",
  },
  { said: [{ who: "Beth", mine: false, text: "sorry who's Kevin", time: "10:02" }], note: "Kevin is in this chat." },
  { said: [{ who: "Dad", mine: false, text: "Ok.", time: "07:15" }], note: "For him, that’s a hug." },
  { said: [{ who: "Alex", mine: true, text: "no worries if not!!", time: "14:26" }], note: "There are worries." },
];

export const KIND_BIRDS: Record<ChatKind, BirdName> = {
  love: "swan",
  group: "seagull",
  friend: "robin",
  family: "hen",
  work: "rooster",
  other: "duck",
};

const ASK: Record<WriterId, string> = {
  frank: "Who would this group fall apart without?",
  margot: "What have we stopped asking each other for?",
  bruce: "What should I say to him on Friday?",
};

/** A finished report by each of them. */
const READ: Record<WriterId, string> = {
  frank: "/samples/quizteama-aguilera",
  margot: "/samples/nora-and-eli/love",
  bruce: "/samples/nora-and-eli/say",
};

export function KindStamps({ onPick }: { onPick?: (kind: ChatKind) => void }) {
  const { Link } = useNav();
  return (
    <ul className="sheet">
      {KIND_ORDER.map((kind) => {
        const inside = (
          <>
            <Stamp bird={KIND_BIRDS[kind]} size={0} />
            <b>{KINDS[kind].label}</b>
            <span>{KINDS[kind].hint}</span>
          </>
        );
        return (
          <li key={kind}>
            {onPick ? (
              <button type="button" onClick={() => onPick(kind)}>
                {inside}
              </button>
            ) : (
              <Link href={`/setup?kind=${kind}`}>{inside}</Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const span = (hours: number) => (hours % 24 === 0 && hours > 48 ? `${hours / 24} days` : `${hours} hours`);

/** The made-up report on the front page, and what it's about. */
export interface Excerpt {
  doc: ReportDoc;
  people: string[];
  messages: number;
  date: number;
}

export function Landing({ features, excerpt }: { features: Features; excerpt: Excerpt }) {
  const { Link } = useNav();
  return (
    <Page className="landing">
      <section className="hero">
        <Wire stops={OVERHEARD} bird="pigeon" name="Frank" />
        <div className="wrap">
          <h1>Let a pigeon read your messages</h1>
          <p className="lead">
            His name is Frank. Upload a WhatsApp, iMessage or Instagram chat and he’ll read every message of it, then write down what he honestly
            thinks of everyone in it. You included.
          </p>
          <p className="actions">
            <Link href="/setup" className="btn">
              Show Frank a chat
            </Link>
            <Link href="/samples/quizteama-aguilera" className="btn quiet">
              Read a sample report
            </Link>
          </p>
          <p className="small">
            {features.local
              ? features.ai
                ? "Every report is free. The reading is done through your own Claude account, so it counts towards your plan’s limits."
                : "Free, and there’s no account to make. Your messages stay in this browser."
              : `Free, and there’s no account to make. Your messages are deleted after ${features.keepDays} days.`}
          </p>
        </div>
      </section>

      <section className="wrap example">
        <div className="example-words">
          <h2>He read a pub quiz team’s group chat</h2>
          <p>
            Five friends, eleven weeks, one lake. We made the chat up so you can see what Frank does with one: he quotes the messages, he
            counts, and he says who’s holding the whole thing together.
          </p>
          <p>
            <Link href="/samples/quizteama-aguilera" className="more">
              Read the whole report
            </Link>
          </p>
          <p>
            <Link href="/samples/nora-and-eli" className="more">
              Or the one about Nora, Eli and a shelf
            </Link>
          </p>
        </div>
        <div className="peek">
          <Letter
            doc={{ ...excerpt.doc, blocks: excerpt.doc.blocks.slice(0, 7) }}
            writer="frank"
            date={excerpt.date}
            byline={`Frank, on ${excerpt.messages} made-up messages between ${listNames(excerpt.people)}`}
          />
        </div>
      </section>

      <section className="band sky">
        <div className="wrap">
          <h2>Bring him any of these</h2>
          <KindStamps />
        </div>
      </section>

      <section className="wrap steps">
        <h2>Getting a chat to him</h2>
        <ol>
          <li>
            <h3>Export it</h3>
            <p>
              WhatsApp, Telegram, LINE and KakaoTalk can do it from the chat’s own menu. Instagram and Messenger make you a file to download.
              iMessage needs a Mac. We’ll show you which buttons to press.
            </p>
          </li>
          <li>
            <h3>Say who’s who</h3>
            <p>Fix the names, join up anyone who changed their number halfway through, and tell him which one is you.</p>
          </li>
          <li>
            <h3>Leave him to read</h3>
            <p>He mutters about individual messages as he goes. When the report arrives, only you can open it until you decide to share it.</p>
          </li>
        </ol>
      </section>

      <section className="wrap">
        <h2>He has colleagues</h2>
        <ul className="writers">
          {Object.values(WRITERS).map((w) => (
            <li key={w.id}>
              <Bird name={w.bird} size={150} />
              <div>
                <h3>{w.name}</h3>
                <p>{w.blurb}</p>
                <p>
                  <Hand>“{ASK[w.id]}”</Hand>
                </p>
                <p>
                  <Link href={READ[w.id]} className="more">
                    Read one by {w.name}
                  </Link>
                </p>
              </div>
            </li>
          ))}
        </ul>
        <p className="aside">Any of the three will write any report, from the first one on.</p>
      </section>

      <section className="band album">
        <div className="wrap">
          <h2>Then ask for another</h2>
          <p>
            There are {FOLLOW_UP_IDS.length} more to choose from, about the same chat, and none of them is locked. Each one asks you a few questions first, so it
            looks in the right place.
          </p>
          <ul className="stamps">
            {FOLLOW_UP_IDS.map((id) => (
              <li key={id}>
                <Link href={`/follow-ups#${id}`}>
                  <Stamp bird={FOLLOW_UPS[id].bird} size={0} />
                  <b>{FOLLOW_UPS[id].name({ kind: "other", other: null, reported: true })}</b>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/follow-ups" className="btn">
            See what each one asks
          </Link>
        </div>
      </section>

      <section className="band sheet-white">
        <div className="wrap care">
          <h2>What happens to your messages</h2>
          <dl>
            <div>
              <dt>Opened on your device</dt>
              <dd>
                {features.local
                  ? "The export is unpacked in your browser, and the chat stays there. This preview has no server to send it to."
                  : "The export is unpacked in your browser. Photos, videos and voice notes never leave it. Only names, times and text are sent."}
              </dd>
            </div>
            <div>
              <dt>{features.local ? "Deleted afterwards" : "Encrypted, then deleted"}</dt>
              <dd>
                Chats are {!features.local && "stored encrypted and "}deleted {features.keepDays} days after your last report, or after {span(features.keepHoursUnused)} if you
                never ask for one. You can delete everything sooner with one button.
              </dd>
            </div>
            <div>
              <dt>{features.ai ? "Read by an AI" : "Read by nobody, so far"}</dt>
              <dd>
                {!features.ai
                  ? "No AI is connected to this copy of the site, so reports are made by counting and the text goes no further."
                  : features.local
                    ? "When you order a report, the text goes to Claude, made by Anthropic, through your own Claude account."
                    : "The text goes to Claude, made by Anthropic, which doesn’t train on it and deletes it within 30 days."}
              </dd>
            </div>
            <div>
              <dt>{features.local ? "Private" : "Private until you say so"}</dt>
              <dd>
                {features.local
                  ? "A report opens only in this browser. You can copy it as text to pass it on."
                  : "A report opens only in your browser until you turn on its link. You can turn it off again."}
              </dd>
            </div>
          </dl>
          <p>
            <Link href="/privacy" className="more">
              The full version, still short
            </Link>
          </p>
        </div>
      </section>

      <section className="last">
        <Postbox />
        <div>
          <h2>He’s not busy</h2>
          <p>One chat, and a pigeon’s honest opinion of it.</p>
          <Link href="/setup" className="btn">
            Show Frank a chat
          </Link>
        </div>
      </section>
    </Page>
  );
}
