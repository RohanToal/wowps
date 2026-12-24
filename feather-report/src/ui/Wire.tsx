"use client";

import { useEffect, useRef, useState } from "react";
import { Bird, type BirdName } from "./Bird";
import { Bubbles, Hand, type Said } from "./bits";
import { useMedia, useOnScreen } from "./hooks";

export interface Stop {
  said: Said[];
  note: string;
}

const WALK = 1700;
const reading = (stop: Stop) => 2600 + 42 * (stop.note.length + stop.said.reduce((n, m) => n + Math.min(m.text.length, 160), 0));

/** The stop after this one: whatever hasn't been visited yet, then round again. */
function following(route: number[], count: number, live: boolean): number | null {
  if (count < 2) return null;
  const here = route[route.length - 1];
  if (!live) return (here + 1) % count;
  for (let i = 0; i < count; i++) if (!route.includes(i)) return i;
  return (here + 1) % count;
}

/**
 * Messages pegged on a telephone wire, and a bird walking along it who stops at each one and says something.
 * `live` is for real messages that keep arriving: new ones are pegged up as they come.
 */
export function Wire({ stops, bird, name, live = false, names = true }: {
  stops: Stop[];
  bird: BirdName;
  name: string;
  live?: boolean;
  names?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const calm = useMedia("(prefers-reduced-motion: reduce)");
  const seen = useOnScreen(box);
  const [paused, setPaused] = useState(false);
  const [walking, setWalking] = useState(false);
  // Which stop hangs at each place along the wire, up to where the bird is now.
  const [route, setRoute] = useState([0]);

  const at = route.length - 1;
  const here = stops[route[at]];
  const next = following(route, stops.length, live);
  const moving = !paused && seen && !(calm && !live);

  useEffect(() => {
    if (!moving || next === null || !here) return;
    const t = walking
      ? setTimeout(() => setWalking(false), calm ? 0 : WALK)
      : setTimeout(() => {
          setRoute((r) => [...r, next]);
          setWalking(true);
        }, reading(here));
    return () => clearTimeout(t);
    // `here` changes identity on every poll. Its place on the wire is what counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moving, walking, at, next === null, calm]);

  if (!here) return null;

  const places = [at - 2, at - 1, at, at + 1, at + 2].flatMap((k) => {
    let index: number | null = k <= at ? (route[k] ?? null) : null;
    if (!live) index = k <= at && k >= 0 ? route[k] : (((k % stops.length) + stops.length) % stops.length);
    else if (k === at + 1) index = next !== null && !route.includes(next) ? next : null;
    const stop = index === null ? undefined : stops[index];
    return stop ? [{ k, stop }] : [];
  });

  return (
    <div className={`wire${live ? " live" : ""}`} ref={box}>
      <div className="wire-line" />
      <div className="wire-strip" style={{ transform: `translateX(calc(${-at} * var(--pitch)))`, transitionDuration: calm ? "0s" : `${WALK}ms` }}>
        {places.map(({ k, stop }) => (
          <div
            key={k}
            className={`hung${k === at && !walking ? " here" : ""}${live ? " arrives" : ""}`}
            style={{ left: `calc(${k} * var(--pitch))` }}
            aria-hidden={k !== at}
          >
            <i className="peg" />
            <i className="peg" />
            <Bubbles said={stop.said} names={names} />
          </div>
        ))}
      </div>
      <Bird name={bird} className={`wire-bird${walking && !calm ? " walks" : ""}`} />
      {!walking && (
        <p className="wire-note" key={at} data-length={here.note.length > 90 ? "long" : here.note.length > 34 ? "medium" : "short"}>
          <span className="sr">{name}: </span>
          <Hand>{here.note}</Hand>
        </p>
      )}
      {stops.length > 1 && !(calm && !live) && (
        <button type="button" className="wire-pause" onClick={() => setPaused(!paused)} aria-label={paused ? `Let ${name} walk on` : `Stop ${name} walking`}>
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden>
            {paused ? <path d="M5 3 L17 10 L5 17 Z" fill="currentColor" /> : <path d="M5 3 h3.500 v14 h-3.500 Z M11.500 3 h3.500 v14 h-3.500 Z" fill="currentColor" />}
          </svg>
        </button>
      )}
    </div>
  );
}
