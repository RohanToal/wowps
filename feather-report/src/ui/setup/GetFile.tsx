"use client";

import { useId, useRef, useState, type DragEvent } from "react";
import { MIN_MESSAGES, openExport, type Folder, type Opened } from "../../engine/parse";
import type { Sample } from "../../engine/samples";
import type { Source } from "../../engine/types";
import { wordsFor } from "../backend";
import { Busy, Trouble } from "../bits";
import { dropped } from "../dropped";
import { useCopy } from "../hooks";
import { Postbox } from "../Postbox";
import { APPS, type Look, type Step } from "./guides";

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The postbox: choose files or drop them in. */
export function Slot({ onOpened, action = "Choose the file", least = MIN_MESSAGES }: {
  onOpened: (opened: Opened) => void;
  action?: string;
  /** How many messages it takes. */
  least?: number;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");

  const take = async (picked: Promise<(File | Folder)[]>) => {
    if (busy) return;
    setTrouble("");
    setBusy(true);
    try {
      // Long enough to see the letter go in.
      const [opened] = await Promise.all([picked.then((files) => openExport(files, least)), pause(950)]);
      onOpened(opened);
    } catch (e) {
      setTrouble(wordsFor(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void take(dropped(e.dataTransfer));
  };

  return (
    <div>
      <label
        htmlFor={id}
        className={`slot${over ? " over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
      >
        <Postbox open={over} fed={busy} />
        {busy ? <Busy>Opening it</Busy> : <span className="btn">{action}</span>}
        <small>Or drop it on the postbox. If the chat came in several files, choose them all at once. They’re opened on your device first.</small>
        <input
          id={id}
          ref={input}
          type="file"
          multiple
          disabled={busy}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            if (files.length) void take(Promise.resolve(files));
          }}
        />
      </label>
      {trouble && <Trouble>{trouble}</Trouble>}
    </div>
  );
}

function Look({ look }: { look: Look }) {
  if ("bar" in look) {
    return (
      <div className="look title-bar" aria-hidden>
        <i>‹</i>
        <b className={look.press === "title" ? "press" : ""}>{look.bar}</b>
        <i className={look.press === "menu" ? "press dots" : "dots"} />
      </div>
    );
  }
  return (
    <div className="look" aria-hidden>
      {look.rows.map((row) => (
        <span key={row} className={row.startsWith("*") ? "press" : ""}>
          {row.replace(/^\*/, "")}
        </span>
      ))}
    </div>
  );
}

function CopyLine({ text }: { text: string }) {
  const [copied, copy] = useCopy();
  return (
    <span className="copy-line">
      <code>{text}</code>
      <button type="button" className="text-btn" onClick={() => void copy(text)}>
        {copied ? "Copied" : "Copy"}
      </button>
    </span>
  );
}

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="guide">
      {steps.map((s) => (
        <li key={s.say}>
          <p>{s.say}</p>
          {s.copy && <CopyLine text={s.copy} />}
          {s.look && <Look look={s.look} />}
        </li>
      ))}
    </ol>
  );
}

const guessDevice = (devices: string[]): number => {
  const agent = typeof navigator === "undefined" ? "" : navigator.userAgent;
  return Math.max(0, devices.indexOf(/android/i.test(agent) ? "Android" : "iPhone"));
};

export function GetFile({ source, onOpened, onSample }: { source: Source; onOpened: (opened: Opened) => void; onSample: (sample: Sample) => void }) {
  const app = APPS.find((a) => a.id === source)!;
  const [which, setWhich] = useState(() => guessDevice(app.guides.map((g) => g.device)));
  const guide = app.guides[which];
  const sample = async (slug: string) => {
    const { findSample } = await import("../../engine/samples");
    onSample(findSample(slug)!);
  };
  return (
    <>
      <h1>Get the chat out of {app.name}</h1>
      {app.guides.length > 1 && (
        <div className="tabs" role="group" aria-label="Your phone">
          {app.guides.map((g, i) => (
            <button key={g.device} type="button" aria-pressed={i === which} onClick={() => setWhich(i)}>
              {g.device}
            </button>
          ))}
        </div>
      )}
      <Steps steps={guide.steps} />
      {guide.stuck && <p className="stuck">{guide.stuck}</p>}
      <Slot onOpened={onOpened} action={source === "imessage" ? "Choose the files" : "Choose the file"} />
      <p className="aside center">
        Nothing to hand? Use a made-up chat:{" "}
        <button type="button" className="text-btn" onClick={() => void sample("nora-and-eli")}>
          a couple
        </button>{" "}
        or{" "}
        <button type="button" className="text-btn" onClick={() => void sample("quizteama-aguilera")}>
          a pub quiz team
        </button>
      </p>
    </>
  );
}
