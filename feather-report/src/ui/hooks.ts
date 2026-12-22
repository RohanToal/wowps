"use client";

import { useEffect, useLayoutEffect, useState, useSyncExternalStore, type RefObject } from "react";

/** False on the server and during the first render. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", changed);
      return () => list.removeEventListener("change", changed);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export function useOnScreen(ref: RefObject<Element | null>): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (!ref.current || !("IntersectionObserver" in window)) return;
    const watcher = new IntersectionObserver(([entry]) => setOn(entry.isIntersecting));
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, [ref]);
  return on;
}

/** Measured before anything is painted. `before` is what a page drawn on the server has to go by. */
export function useWidth(ref: RefObject<Element | null>, before: number): number {
  const [width, setWidth] = useState(before);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const measure = () => setWidth(Math.round(box.getBoundingClientRect().width));
    measure();
    if (!("ResizeObserver" in window)) return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(box);
    return () => watcher.disconnect();
  }, [ref]);
  return width;
}

/**
 * The steps of a form. Each is a place in the browser's history, so Back goes one step back and not
 * off the page. `from` is the step it was opened from.
 */
export function useSteps<Step extends string>(first: Step): { step: Step; from: Step | null; to: (next: Step) => void } {
  const [at, setAt] = useState<{ step: Step; from: Step | null }>({ step: first, from: null });
  useEffect(() => {
    const moved = () => {
      const place = window.history.state as { step?: Step; from?: Step } | null;
      setAt({ step: place?.step ?? first, from: place?.from ?? null });
    };
    window.addEventListener("popstate", moved);
    return () => window.removeEventListener("popstate", moved);
  }, [first]);
  const to = (next: Step) => {
    const place = { step: next, from: at.step };
    window.history.pushState(place, "");
    setAt(place);
    window.scrollTo(0, 0);
  };
  return { ...at, to };
}

/** Copies text and says so for a moment. */
export function useCopy(): [copied: boolean, copy: (text: string) => Promise<void>] {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = async (text: string) => {
    let done = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older browsers, and pages that aren't served over https.
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.append(area);
      area.select();
      done = document.execCommand("copy");
      area.remove();
    }
    setCopied(done);
  };
  return [copied, copy];
}
