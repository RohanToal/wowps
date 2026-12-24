"use client";

import { useCopy } from "./hooks";

/** Something the reader could send. It looks like one of their messages, but nobody has sent it. */
export function Draft({ text }: { text: string }) {
  const [copied, copy] = useCopy();
  return (
    <figure className="draft">
      <blockquote className="bubble mine" dir="auto">
        <span>{text}</span>
      </blockquote>
      <figcaption>
        Not sent yet
        <button type="button" className="text-btn" onClick={() => void copy(text)}>
          {copied ? "Copied" : "Copy it"}
        </button>
      </figcaption>
    </figure>
  );
}
