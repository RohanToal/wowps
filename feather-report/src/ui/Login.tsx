"use client";

import { useState, type FormEvent } from "react";
import { useBackend, useMe, wordsFor } from "./backend";
import { Trouble } from "./bits";

/** Email, then the six digits that were sent to it. */
export function Login({ onDone, action = "Send me a code" }: { onDone: () => void; action?: string }) {
  const backend = useBackend();
  const { refresh } = useMe();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setTrouble("");
    try {
      await work();
    } catch (e) {
      setTrouble(wordsFor(e));
    }
    setBusy(false);
  };
  const send = () =>
    run(async () => {
      await backend.sendCode(email);
      setCode("");
      setSent(true);
    });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!sent) void send();
    else
      void run(async () => {
        await backend.checkCode(email, code);
        await refresh();
        onDone();
      });
  };

  return (
    <form className="login" onSubmit={submit}>
      {sent ? (
        <label className="field">
          <span>The six digits we sent to {email}</span>
          <input
            className="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={7}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))}
          />
        </label>
      ) : (
        <label className="field">
          <span>Your email</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      )}
      {trouble && <Trouble>{trouble}</Trouble>}
      <p className="actions">
        <button className="btn" disabled={busy || (sent ? code.replace(/\D/g, "").length !== 6 : !email)}>
          {busy ? "One moment" : sent ? "That’s the code" : action}
        </button>
        {sent && (
          <>
            <button type="button" className="text-btn" onClick={() => void send()} disabled={busy}>
              Send another
            </button>
            <button type="button" className="text-btn" onClick={() => setSent(false)} disabled={busy}>
              Wrong address
            </button>
          </>
        )}
      </p>
    </form>
  );
}
