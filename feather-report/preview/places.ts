import { isFollowUp } from "../src/engine/followups";
import { SAMPLES } from "../src/engine/samples";

/**
 * Addresses inside a single page. Only a plain name may stand behind the #, so each place has one: `/chats/abc#next` is `#chat-abc-next`.
 * Whatever doesn't fit in the name travels in the browser's history.
 */
export function nameOf(href: string): string {
  const { pathname, searchParams, hash } = new URL(href, "https://here");
  const [, first, id, part] = pathname.split("/");
  const words = (...all: (string | null | undefined)[]) => all.filter(Boolean).join("-");
  const anchor = hash.slice(1);
  if (first === "r") return words("report", id);
  if (first === "samples") return words("sample", id, part);
  if (first === "chats" && id) return part === "next" ? words("next", id, searchParams.get("about")) : words(part ?? "chat", id, anchor);
  return words(first, anchor);
}

export function hrefOf(name: string): string {
  const [first, id, ...more] = name.split("-");
  const rest = more.join("-");
  if (first === "report" && id) return `/r/${id}`;
  if (first === "chat" && id) return `/chats/${id}${rest && `#${rest}`}`;
  if (first === "numbers" && id) return `/chats/${id}/numbers`;
  if (first === "next" && id && isFollowUp(rest)) return `/chats/${id}/next?about=${rest}`;
  if (first === "sample") {
    const slug = SAMPLES.map((s) => s.slug).find((s) => name.startsWith(`sample-${s}`));
    const about = slug && name.slice(`sample-${slug}-`.length);
    if (slug) return `/samples/${slug}${about && `/${about}`}`;
  }
  if (name.startsWith("follow-ups")) return `/follow-ups${isFollowUp(rest) ? `#${rest}` : ""}`;
  return ["setup", "chats", "faq", "privacy"].includes(name) ? `/${name}` : "/";
}

type How = "went" | "returned";

let here = "/";
let moved: (href: string, how: How) => void = () => {};

/** What the address says now. A step inside a screen leaves the page where it is. */
function read(): string {
  const noted = (window.history.state as { href?: string } | null)?.href;
  const name = window.location.hash.slice(1);
  if (noted && nameOf(noted) === name) return noted;
  return name === nameOf(here) ? here : hrefOf(name);
}

export const place = () => here;

export function go(href: string, how: "push" | "replace" = "push"): void {
  const name = nameOf(href);
  here = href;
  // Setting the hash the ordinary way is what tells the page around this one to follow along.
  if (name !== window.location.hash.slice(1)) {
    if (how === "push") window.location.hash = name;
    else window.location.replace(`#${name}`);
  } else if (how === "push") {
    window.history.pushState(null, "");
  }
  window.history.replaceState({ href }, "");
  moved(href, "went");
}

/** Starts at what the address says, or at `from` when an older version of the page was somewhere else. */
export function startPlaces(from?: string): void {
  here = read();
  if (from) go(from, "replace");
  const look = () => {
    const href = read();
    if (href === here) return;
    here = href;
    moved(href, "returned");
  };
  window.addEventListener("popstate", look);
  window.addEventListener("hashchange", look);
}

export function whenMoved(tell: typeof moved): () => void {
  moved = tell;
  return () => {
    moved = () => {};
  };
}
