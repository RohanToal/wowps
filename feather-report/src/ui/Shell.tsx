"use client";

import type { ReactNode } from "react";
import { BRAND } from "../brand";
import { useMe } from "./backend";
import { Logo } from "./bits";
import { useNav } from "./nav";

export function Header({ bare = false }: { bare?: boolean }) {
  const { Link } = useNav();
  return (
    <header className="top">
      <Link href="/" aria-label={`${BRAND.name}, home`}>
        <Logo />
      </Link>
      {!bare && (
        <nav>
          <Link href="/samples/quizteama-aguilera" className="wide">
            Sample report
          </Link>
          <Link href="/faq" className="wide">
            Questions
          </Link>
          <Link href="/chats">Your chats</Link>
        </nav>
      )}
    </header>
  );
}

export function Footer() {
  const { Link } = useNav();
  const { me } = useMe();
  return (
    <footer className="foot">
      <div>
        <Logo />
        <p>
          Frank is made up.{" "}
          {me && !me.features.ai
            ? "No AI is connected to this copy of the site, so his reports only count things."
            : "The reading is done by Claude, an AI model made by Anthropic, and it can be wrong about people."}
        </p>
      </div>
      <nav aria-label="More pages">
        <Link href="/setup">Show Frank a chat</Link>
        <Link href="/samples/nora-and-eli">Sample: a couple</Link>
        <Link href="/samples/quizteama-aguilera">Sample: a group</Link>
        <Link href="/follow-ups">Follow-up reports</Link>
        <Link href="/chats">Your chats</Link>
        <Link href="/faq">Questions</Link>
        <Link href="/privacy">Privacy</Link>
        {BRAND.contact && <a href={`mailto:${BRAND.contact}`}>Contact</a>}
      </nav>
      <p className="small">Not connected to WhatsApp, Apple, Meta, Telegram, LINE or Kakao.</p>
    </footer>
  );
}

export const Progress = ({ at, of }: { at: number; of: number }) => (
  <div className="progress" role="progressbar" aria-label="How far you are" aria-valuenow={at} aria-valuemin={0} aria-valuemax={of}>
    <i style={{ width: `${(at / of) * 100}%` }} />
  </div>
);

export function Page({ children, className = "", bare, foot = true }: { children: ReactNode; className?: string; bare?: boolean; foot?: boolean }) {
  return (
    <>
      <Header bare={bare} />
      <main className={className}>{children}</main>
      {foot && <Footer />}
    </>
  );
}
