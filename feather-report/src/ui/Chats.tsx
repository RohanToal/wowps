"use client";

import { useCallback, useEffect, useState } from "react";
import { shortDate, thousands } from "../engine/stats";
import { WRITERS } from "../engine/writers";
import type { ChatSummary, ReportSummary } from "../shared";
import { useBackend, useMe, wordsFor } from "./backend";
import { Busy, Stamp, Trouble } from "./bits";
import { KIND_BIRDS } from "./Landing";
import { Login } from "./Login";
import { useNav } from "./nav";
import { appName } from "./setup/guides";
import { Page } from "./Shell";
import { Sure } from "./Sure";

const HOUR = 3_600_000;

export function timeLeft(expires: number, now = Date.now()): string {
  const hours = Math.max(1, Math.round((expires - now) / HOUR));
  return hours < 48 ? `in ${hours} ${hours === 1 ? "hour" : "hours"}` : `in ${Math.round(hours / 24)} days`;
}

/** What a report is called before it has a title, and after. */
export function reportName(r: ReportSummary): string {
  const name = WRITERS[r.writer].name;
  if (r.status === "failed") return `${name} couldn’t finish this one`;
  if (r.status !== "done") return `${name} is on it`;
  return r.title || "Untitled";
}

/** What was asked for. Only a question is in their own words. */
export const askedLine = ({ about, asked }: Pick<ReportSummary, "about" | "asked">) => (about === "question" ? `“${asked}”` : asked);

export function ReportRows({ reports }: { reports: ReportSummary[] }) {
  const { Link } = useNav();
  return (
    <ul className="rows">
      {reports.map((r) => (
        <li key={r.id}>
          <Link href={`/r/${r.id}`}>
            <Stamp bird={WRITERS[r.writer].bird} size={56} />
            <span>
              <b>
                <bdi>{reportName(r)}</bdi>
              </b>
              {r.asked && (
                <span>
                  <bdi>{askedLine(r)}</bdi>
                </span>
              )}
              <span className="small">
                {WRITERS[r.writer].name}, {shortDate(r.created)}
                {r.shared && ", shared"}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Chats() {
  const backend = useBackend();
  const { me, refresh } = useMe();
  const { Link, go } = useNav();
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [trouble, setTrouble] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  const load = useCallback(() => backend.listChats().then(setChats, (e) => setTrouble(wordsFor(e))), [backend]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Page className="narrow stack">
      <h1>Your chats</h1>
      {trouble && <Trouble>{trouble}</Trouble>}
      {!chats && !trouble && <Busy>Looking them up</Busy>}
      {chats?.length === 0 && (
        <div className="empty">
          <Stamp bird="pigeon" size={120} />
          <p>Nothing here yet. Chats you upload in this browser turn up on this page, with everything written about them.</p>
        </div>
      )}
      {chats?.map((c) => (
        <section key={c.id} className="chat-card">
          <Link href={`/chats/${c.id}`} className="chat-head">
            <Stamp bird={KIND_BIRDS[c.kind]} size={84} />
            <span>
              <h2>
                <bdi>{c.title}</bdi>
              </h2>
              <span className="small">
                {thousands(c.total)} messages from {appName(c.source)}
              </span>
              <span className="small">{c.expires ? `Messages deleted ${timeLeft(c.expires)}` : "Messages deleted, reports kept"}</span>
            </span>
          </Link>
          {c.reports.length > 0 && <ReportRows reports={c.reports} />}
        </section>
      ))}
      <p className="actions">
        <Link href="/setup" className="btn">
          {chats?.length ? "Show Frank another chat" : "Show Frank a chat"}
        </Link>
      </p>

      {me?.features.mail && (
        <section className="account">
          {me.email ? (
            <>
              <p>
                Signed in as <b>{me.email}</b>.
              </p>
              <button
                type="button"
                className="text-btn"
                onClick={async () => {
                  await backend.logout();
                  await refresh();
                  setChats([]);
                }}
              >
                Sign out of this browser
              </button>
            </>
          ) : signingIn ? (
            <Login
              onDone={() => {
                setSigningIn(false);
                void load();
              }}
            />
          ) : (
            <>
              <p>Used Frank on another device, or want to? Sign in with your email and your chats follow you.</p>
              <button type="button" className="btn quiet" onClick={() => setSigningIn(true)}>
                Sign in
              </button>
            </>
          )}
        </section>
      )}
      {(Boolean(chats?.length) || me?.email) && (
        <div className="page-end">
          <Sure
            ask="Delete every chat and every report you have here, and your email address too? Links you’ve shared stop working. There’s no way back."
            yes="Delete everything"
            onYes={async () => {
              await backend.deleteEverything();
              await refresh();
              setChats([]);
              go("/chats", "replace");
            }}
          >
            Delete everything I have here
          </Sure>
        </div>
      )}
    </Page>
  );
}
