"use client";

import { Stamp } from "@/ui/bits";
import { Page } from "@/ui/Shell";

export default function Broken({ reset }: { error: Error; reset: () => void }) {
  return (
    <Page className="narrow quiet-page">
      <Stamp bird="duck" size={130} />
      <h1>That broke</h1>
      <p className="lead">It’s our fault and not yours. Your chats and reports are still where you left them.</p>
      <p className="actions">
        <button type="button" className="btn" onClick={reset}>
          Try again
        </button>
      </p>
    </Page>
  );
}
