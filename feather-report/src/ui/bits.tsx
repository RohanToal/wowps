import type { ReactNode } from "react";
import { BRAND } from "../brand";
import type { MessageKind } from "../engine/types";
import { HELPLINES } from "../engine/followups";
import { curly } from "../engine/markup";
import { Bird, type BirdName } from "./Bird";

/** Every bird keeps the same stamp colour everywhere. */
const GROUND: Record<BirdName, string> = {
  pigeon: "#f6c945",
  dove: "#a9d5c4",
  goose: "#8fc1e6",
  magpie: "#f6c945",
  hen: "#cfe0b0",
  peacock: "#f7b7a3",
  owl: "#b9c6ee",
  swan: "#f3a7a0",
  seagull: "#f6c945",
  cuckoo: "#bfe0d2",
  parrot: "#a9d5c4",
  duck: "#f7d08a",
  crow: "#d6c3ec",
  woodpecker: "#bcd9ee",
  robin: "#d9e6c3",
  heron: "#f7b7a3",
  ostrich: "#a9d5ea",
  penguin: "#f3b3c0",
  rooster: "#b9c6ee",
  flamingo: "#a9d5c4",
  swallow: "#f7d08a",
  pelican: "#a9d5ea",
  stork: "#cfe0b0",
};

/** A postage stamp with a bird on it. */
export function Stamp({ bird, size = 96, label, className = "" }: { bird: BirdName; size?: number; label?: string; className?: string }) {
  return (
    <span className={`stamp ${className}`} style={{ width: size }}>
      <span className="stamp-picture" style={{ background: GROUND[bird] }}>
        <Bird name={bird} size="100%" label={label} />
      </span>
    </span>
  );
}

/** The ink that cancels a stamp, with a date in it. */
export function Postmark({ top, bottom, middle }: { top: string; middle: string; bottom?: string }) {
  return (
    <svg viewBox="0 0 190 100" className="postmark" aria-hidden focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="2.2">
        <circle cx="50" cy="50" r="46" />
        <circle cx="50" cy="50" r="30" strokeWidth="1.4" />
        {[30, 41, 52, 63, 74].map((y) => (
          <path key={y} d={`M100 ${y} q11 -8 22 0 t22 0 t22 0 t22 0`} strokeLinecap="round" />
        ))}
      </g>
      <g fill="currentColor" textAnchor="middle" fontFamily="var(--body)" fontWeight="650">
        <path id="pm-arc" d="M14 50 a36 36 0 0 1 72 0" fill="none" />
        <text fontSize="11.5">
          <textPath href="#pm-arc" startOffset="50%">
            {top}
          </textPath>
        </text>
        <text x="50" y="50" fontSize="14">
          {middle}
        </text>
        <text x="50" y="64" fontSize="12.5">
          {bottom}
        </text>
      </g>
    </svg>
  );
}

/** Text that may name the list of helplines, which then becomes a link. */
export function WithHelpline({ children }: { children: string }) {
  const [before, ...after] = children.split(HELPLINES);
  if (!after.length) return children;
  return (
    <>
      {before}
      <a href={`https://${HELPLINES}`} rel="noreferrer">
        {HELPLINES}
      </a>
      {after.join(HELPLINES)}
    </>
  );
}

/** Something a bird wrote by hand. */
export function Hand({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`hand ${className}`}>{children}</span>;
}

export function Logo() {
  return (
    <span className="logo">
      <Stamp bird="pigeon" size={44} />
      {BRAND.name}
    </span>
  );
}

export function Trouble({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="trouble" role="alert">
      <Stamp bird="ostrich" size={60} />
      <div>
        <p>{typeof children === "string" ? curly(children) : children}</p>
        {action}
      </div>
    </div>
  );
}

export function Busy({ children = "One moment" }: { children?: ReactNode }) {
  return (
    <p className="busy" role="status">
      <Bird name="pigeon" size={56} className="walks" />
      <span>{children}</span>
    </p>
  );
}

const SENT: Record<Exclude<MessageKind, "text">, string> = {
  photo: "Photo",
  video: "Video",
  voice: "Voice note",
  sticker: "Sticker",
  gif: "GIF",
  file: "File",
  media: "Photo or video",
  call: "Call",
  missed: "Missed call",
  deleted: "Deleted message",
  place: "Location",
  contact: "Contact",
  poll: "Poll",
  empty: "Not in the export",
};

export interface Said {
  who: string;
  mine: boolean;
  text: string;
  kind?: MessageKind;
  /** The clock time, when it matters. */
  time?: string;
}

/** Chat bubbles. Names are shown when the speaker changes, unless there are only two people. */
export function Bubbles({ said, names = true }: { said: Said[]; names?: boolean }) {
  return (
    <ol className="bubbles" dir="ltr">
      {said.map((m, i) => {
        const first = i === 0 || said[i - 1].who !== m.who;
        return (
          <li key={i} className={`bubble${m.mine ? " mine" : ""}${first ? " first" : ""}`}>
            {first && <b className={names ? undefined : "sr"}>{m.who}</b>}
            {m.kind && m.kind !== "text" && <i>{SENT[m.kind]}</i>}
            {m.text && <span dir="auto">{m.text}</span>}
            {m.time && <time>{m.time}</time>}
          </li>
        );
      })}
    </ol>
  );
}
