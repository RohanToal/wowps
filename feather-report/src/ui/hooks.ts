"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type Dispatch, type RefObject, type SetStateAction } from "react";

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

/** Hands a keyboard or a screen reader on to what just replaced the button they pressed. */
export function goOnFrom(selector = "main h1"): void {
  const place = document.querySelector<HTMLElement>(selector);
  if (!place) return;
  if (!place.hasAttribute("tabindex")) place.tabIndex = -1;
  place.focus({ preventScroll: true });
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
  const last = useRef(at.step);
  useEffect(() => {
    if (last.current === at.step) return;
    last.current = at.step;
    goOnFrom();
  }, [at.step]);
  const to = (next: Step) => {
    // Whatever else is noted there belongs to the router.
    const place = { ...window.history.state, step: next, from: at.step };
    window.history.pushState(place, "");
    setAt(place);
    window.scrollTo(0, 0);
  };
  return { ...at, to };
}

const onScreen = new Map<string, unknown>();
let handedOver: Record<string, unknown> = {};

/** What is being filled in right now. The preview saves it when a new version takes over the page, and puts it back. */
export const drafts = {
  save: (): Record<string, unknown> => Object.fromEntries(onScreen),
  restore: (saved: Record<string, unknown>) => {
    handedOver = saved;
  },
};

/** State that somebody typed. It lasts exactly as long as its screen does. */
export function useDraft<T>(name: string, first: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => (Object.hasOwn(handedOver, name) ? (handedOver[name] as T) : first));
  useEffect(() => {
    delete handedOver[name];
    onScreen.set(name, value);
    return () => {
      onScreen.delete(name);
    };
  }, [name, value]);
  return [value, setValue];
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
