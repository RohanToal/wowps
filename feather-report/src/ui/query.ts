import { isFollowUp } from "../engine/followups";
import { findSample } from "../engine/samples";
import type { ChatKind } from "../engine/types";
import { isWriter, KINDS } from "../engine/writers";

/** What the end of an address says. Anyone can write anything there, so none of it is taken on trust. */
export type Query = Record<string, string | string[] | undefined>;

const word = (value: Query[string]) => (typeof value === "string" ? value : undefined);
const list = (value: Query[string]) => word(value)?.split(",").filter(Boolean);

export const setupFrom = ({ kind, sample, into, also }: Query) => ({
  kind: Object.hasOwn(KINDS, word(kind) ?? "") ? (kind as ChatKind) : undefined,
  sample: findSample(word(sample) ?? "")?.slug,
  into: word(into),
  also: list(also),
});

/** Null when it doesn't say which report is wanted. */
export function nextFrom({ about, ask, writer, with: also }: Query) {
  if (!isFollowUp(about)) return null;
  const hand = word(writer) ?? "";
  return { about, ask: word(ask)?.slice(0, 500), writer: isWriter(hand) ? hand : undefined, also: list(also) };
}
