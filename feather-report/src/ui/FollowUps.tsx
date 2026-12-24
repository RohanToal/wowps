"use client";

import { useState } from "react";
import { alwaysAsked, FOLLOW_UP_IDS, FOLLOW_UPS, type Ask, type FollowUpId, type Scene } from "../engine/followups";
import { WRITERS, type WriterId } from "../engine/writers";
import { Stamp } from "./bits";
import { listNames } from "./Letter";
import { useNav } from "./nav";
import { sampleHref } from "./SampleScreen";
import { Page } from "./Shell";

/** Some follow-ups ask different things about two people than about a group. */
const SCENES: Record<"two" | "group", { label: string; scene: Scene }> = {
  two: { label: "Two people", scene: { kind: "love", other: "Sam", reported: true } },
  group: { label: "A group", scene: { kind: "group", other: null, reported: true } },
};

const COUNTS = ["", "", "two", "three", "four"];
/** "Time together" in the middle of a sentence. "I" stays as it is. */
const lower = (text: string) => (/^I\b/.test(text) ? text : text.replace(/^./, (first) => first.toLowerCase()));

/** What can be answered, as a sentence. With nothing to pick from, it's what the empty box says, in italics. */
function answersTo(ask: Ask, { other }: Scene) {
  const options = [
    ...(ask.people === "everyone" ? (other ? ["you", other] : ["anyone in the chat"]) : ask.people === "others" ? ["anyone but you"] : []),
    ...(ask.chats ? ["any of the chats"] : []),
    ...(ask.choices ?? []).map(lower),
  ];
  if (!options.length) return <i>{ask.words}</i>;
  // Some answers have commas of their own.
  const [between, last] = options.some((o) => o.includes(",")) ? ["; ", "; or "] : [", ", " or "];
  const list = options.length > 1 ? `${options.slice(0, -1).join(between)}${last}${options[options.length - 1]}` : options[0];
  const some = COUNTS[ask.most ?? 1];
  return `${some ? `Up to ${some}: ${list}` : list.replace(/^./, (first) => first.toUpperCase())}.${ask.words ? " Or in your own words." : ""}`;
}

function Asked({ asks, scene }: { asks: Ask[]; scene: Scene }) {
  return (
    <dl>
      {asks.map((a) => (
        <div key={a.id}>
          <dt>{a.question}</dt>
          <dd>{answersTo(a, scene)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Everything that can follow a first report, and what it asks before it's written. */
export function FollowUps({ samples }: { samples: { about: FollowUpId; writer: WriterId; slug: string }[] }) {
  const { Link } = useNav();
  const [which, setWhich] = useState<keyof typeof SCENES>("two");
  const { scene } = SCENES[which];
  return (
    <Page className="narrow all-reports">
      <h1>
        Every <span className="unbroken">follow-up</span> report
      </h1>
      <p className="lead">
        There are {FOLLOW_UP_IDS.length}. Order as many as you like about any chat, from {listNames(Object.values(WRITERS).map((w) => w.name)).replace(" and ", " or ")}. Each one asks you a few questions
        first, and you can skip nearly all of those.
      </p>
      <p>Most questions have answers to tap. Where there’s only a box to write in, this page shows what it says in italics.</p>
      <div className="for-whom" role="group" aria-label="What the chat is between">
        {(Object.keys(SCENES) as (keyof typeof SCENES)[]).map((s) => (
          <button key={s} type="button" aria-pressed={which === s} onClick={() => setWhich(s)}>
            {SCENES[s].label}
          </button>
        ))}
      </div>
      {scene.other && <p className="small">{scene.other} stands in for whoever you’re talking to.</p>}

      <ol className="reports">
        {FOLLOW_UP_IDS.map((id) => (
          <li key={id} id={id}>
            <Stamp bird={FOLLOW_UPS[id].bird} size={92} />
            <div>
              <h2>{FOLLOW_UPS[id].name(scene)}</h2>
              <p>{FOLLOW_UPS[id].what(scene)}</p>
              <Asked asks={FOLLOW_UPS[id].asks(scene)} scene={scene} />
              {samples
                .filter((s) => s.about === id)
                .map((s) => (
                  <Link key={s.slug} href={sampleHref(s.slug, id)} className="more">
                    Read one by {WRITERS[s.writer].name}
                  </Link>
                ))}
            </div>
          </li>
        ))}
      </ol>

      <section className="also-asked">
        <h2>All of them ask this too</h2>
        <Asked asks={alwaysAsked("question", scene)} scene={scene} />
        <dl>
          <div>
            <dt>Are there new messages?</dt>
            <dd>Export the chat again, and only what’s new is added.</dd>
          </div>
          <div>
            <dt>Who should write it, and in which language?</dt>
            <dd>Any of the three, in the language you like.</dd>
          </div>
        </dl>
      </section>

      <p className="actions">
        <Link href="/setup" className="btn">
          Show Frank a chat
        </Link>
        <Link href="/chats" className="btn quiet">
          Go to your chats
        </Link>
      </p>
    </Page>
  );
}
