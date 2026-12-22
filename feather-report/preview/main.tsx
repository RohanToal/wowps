import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { drafts, goOnFrom } from "../src/ui/hooks";
import type { Nav } from "../src/ui/nav";
import { findClaude, type Handover } from "./claude";
import { Everything } from "./Everything";
import { Link } from "./Link";
import { local, LOCAL } from "./local";
import { go, place, startPlaces, whenMoved } from "./places";

const nav: Nav = { Link, go, anchor: () => new URL(place(), "https://here").hash.slice(1) };

function App() {
  const [href, setHref] = useState(place);
  useEffect(
    () =>
      whenMoved((next, how) => {
        // Going back, the browser finds the right height on its own.
        if (how === "returned") return setHref(next);
        flushSync(() => setHref(next));
        const target = document.getElementById(nav.anchor());
        if (target) target.scrollIntoView();
        else window.scrollTo(0, 0);
        goOnFrom(target ? `#${target.id}` : undefined);
      }),
    [],
  );
  // Until it's certain that Claude can't be asked, it's assumed it can. Finding out may take a while.
  const [ai, setAi] = useState(true);
  useEffect(() => void findClaude().then((claude) => setAi(claude !== null)), []);
  const backend = useMemo(() => local(ai, () => setAi(false)), [ai]);
  return <Everything nav={nav} backend={backend} href={href} features={{ ...LOCAL, ai }} />;
}

function start(from: Handover = {}): void {
  if (from.drafts) drafts.restore(from.drafts);
  startPlaces(from.href);
  createRoot(document.getElementById("app")!).render(<App />);
  document.documentElement.classList.remove("elsewhere");
}

const hot = globalThis.claude?.hot;
hot?.snapshot?.(() => ({ href: place(), drafts: drafts.save() }));
if (hot?.ready) hot.ready(start);
else start(hot?.data);
