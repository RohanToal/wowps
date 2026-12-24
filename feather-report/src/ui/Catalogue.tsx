"use client";

import { catalogue, FOLLOW_UPS, FOLLOW_UP_IDS, sceneOf, type FollowUpId } from "../engine/followups";
import { KINDS } from "../engine/writers";
import type { ChatDetail } from "../shared";
import { Hand, Stamp } from "./bits";
import { useNav } from "./nav";

/** Where a follow-up is ordered. */
export const nextHref = (chat: string, about: FollowUpId, more: Record<string, string> = {}) =>
  `/chats/${chat}/next?${new URLSearchParams({ about, ...more })}`;

/** Questions nobody has asked yet: what the last reports suggested, then what suits the kind of chat. */
export function questionsFor(chat: Pick<ChatDetail, "reports" | "ideas" | "kind">): string[] {
  const asked = new Set(chat.reports.map((r) => r.asked));
  return [...new Set([...chat.ideas, ...KINDS[chat.kind].questions])].filter((q) => !asked.has(q)).slice(0, 4);
}

/** Follow-ups they haven't had, the ones that suit the chat best first. */
export function suggestionsFor(chat: Pick<ChatDetail, "reports" | "kind">, most = 3): FollowUpId[] {
  const had = new Set(chat.reports.map((r) => r.about));
  const { first, rest } = catalogue(chat.kind);
  return [...first, ...rest].filter((id) => id !== "question" && !had.has(id)).slice(0, most);
}

export function QuestionLinks({ questions, href }: { questions: string[]; href: (question: string) => string }) {
  const { Link } = useNav();
  return (
    <ul className="questions">
      {questions.map((q) => (
        <li key={q}>
          <Link href={href(q)}>
            <Hand>
              <bdi>{q}</bdi>
            </Hand>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function FollowUpRows({ chat, ids }: { chat: ChatDetail; ids: FollowUpId[] }) {
  const { Link } = useNav();
  const scene = sceneOf(chat, chat.reported);
  const had = new Set(chat.reports.map((r) => r.about));
  return (
    <ul className="catalogue">
      {ids.map((id) => {
        const f = FOLLOW_UPS[id];
        return (
          <li key={id}>
            <Link href={nextHref(chat.id, id)}>
              <Stamp bird={f.bird} size={68} />
              <span>
                <b>{f.name(scene)}</b>
                <span>{f.what(scene)}</span>
                {had.has(id) && id !== "question" && <span className="small">You’ve had one of these</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Everything that can be ordered next. All of it is open, from the first day. */
export function Catalogue({ chat }: { chat: ChatDetail }) {
  const { first, rest } = catalogue(chat.kind);
  // Before there is any report, the full one leads.
  const lead = chat.reported ? first : (["second", ...first] as FollowUpId[]);
  return (
    <section id="next" className="ask">
      <h2>{chat.reported ? "What next?" : "What would you like to know?"}</h2>
      <p>
        There are {FOLLOW_UP_IDS.length} reports to choose from. Frank, Margot and Bruce each write all of them, and every one asks you a few questions first.
      </p>
      <h3>Ask one of these</h3>
      <QuestionLinks questions={questionsFor(chat)} href={(q) => nextHref(chat.id, "question", { ask: q })} />
      <h3>Good for this chat</h3>
      <FollowUpRows chat={chat} ids={lead} />
      <h3>All the others</h3>
      <FollowUpRows chat={chat} ids={rest.filter((id) => !lead.includes(id))} />
    </section>
  );
}
