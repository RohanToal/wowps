"use client";

import { useState, type ReactNode } from "react";
import { wordsFor } from "./backend";
import { Trouble } from "./bits";

/** A button that asks once more before it does something that can't be undone. */
export function Sure({ children, ask, yes, onYes }: { children: ReactNode; ask: ReactNode; yes: string; onYes: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  if (!asking) {
    return (
      <button type="button" className="text-btn" onClick={() => setAsking(true)}>
        {children}
      </button>
    );
  }
  const go = async () => {
    setBusy(true);
    try {
      await onYes();
    } catch (e) {
      setTrouble(wordsFor(e));
      setBusy(false);
    }
  };
  return (
    <div className="sure" role="alertdialog" aria-label={yes}>
      <p>{ask}</p>
      {trouble && <Trouble>{trouble}</Trouble>}
      <p className="actions">
        <button type="button" className="btn small" disabled={busy} onClick={() => void go()}>
          {yes}
        </button>
        <button type="button" className="btn quiet small" disabled={busy} onClick={() => setAsking(false)} autoFocus>
          Keep it
        </button>
      </p>
    </div>
  );
}
