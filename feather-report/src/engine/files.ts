import type { Cut, Hole } from "./types";

/**
 * Instagram and Messenger put a long chat in several files: the latest messages in message_1.json, the ones
 * before those in message_2.json, and so on. This is about chats of which some files are here and some aren't.
 */
export type Files = Extract<Cut, { why: "part" }>;

/** No chat has more. A file with a strange name can say it's number two billion. */
export const MOST_FILES = 1000;

export function filesOf(list: Files["here"], full: boolean): Files {
  const here = new Map<number, Files["here"][number]>();
  for (const [n, from, to] of list) {
    const [, a, b] = here.get(n) ?? [n, from, to];
    here.set(n, [n, Math.min(a, from), Math.max(b, to)]);
  }
  return { why: "part", here: [...here.values()].sort((a, b) => a[0] - b[0]), full };
}

/** The numbers of the files that aren't here. */
export function missingFiles({ here, full }: Files): number[] {
  const numbers = new Set(here.map(([n]) => n));
  const last = Math.max(...numbers) + (full ? 1 : 0);
  return Array.from({ length: last }, (_, i) => i + 1).filter((n) => !numbers.has(n));
}

/** The stretches that the missing files cover, as far as there's something on both sides. */
export function holesBetween({ here }: Files): Hole[] {
  const holes = here.slice(1).flatMap(([n, , end], i): Hole[] => {
    const [newer, start] = here[i];
    return n > newer + 1 && end < start ? [[end, start]] : [];
  });
  return holes.reverse();
}

/** The files of two exports together. Null when that isn't what they are about. */
export function bothFiles(a?: Cut, b?: Cut): Files | null {
  return a?.why === "part" && b?.why === "part" ? filesOf([...a.here, ...b.here], a.full && b.full) : null;
}

const DAY = 86_400_000;

/** Without being told otherwise, Instagram and Facebook export the last year and nothing before it. */
export const coversOneYear = (from: number, to: number) => Math.abs(to - from - 361 * DAY) <= 11 * DAY;

/** Whether there may be something before the first message. */
export const startsEarlier = (cut?: Cut | null): boolean => Boolean(cut && (cut.why !== "part" || cut.full));
