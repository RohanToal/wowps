/** The part of the page's own `window.claude` that the preview uses. It asks Claude on the account of whoever is looking. */
export interface Sample {
  (
    input: string | { role: "user" | "assistant"; content: string }[],
    options?: { onText?: (soFar: { text: string }) => void; signal?: AbortSignal; modelTier?: "default" | "complex"; cache?: false },
  ): Promise<{ text: string; truncated: boolean }>;
  json(input: string, options?: { signal?: AbortSignal; cache?: false }): Promise<unknown>;
  limits?(): Promise<{ maxPromptBytes: number }>;
}

/** What one version of the page hands to the next, when it's updated while somebody has it open. */
export interface Handover {
  href?: string;
  drafts?: Record<string, unknown>;
}

declare global {
  var claude:
    | {
        use(name: "sample"): Promise<Sample | null>;
        hot?: { data?: Handover; snapshot?(take: () => Handover): void; ready?(start: (from?: Handover) => void): void };
      }
    | undefined;
}

/** What fits in one request, in bytes. A little less than what is allowed. */
export async function roomIn(claude: Sample): Promise<number> {
  const limits = await claude.limits?.().catch(() => null);
  return Math.floor((limits?.maxPromptBytes ?? 256 * 1024) * 0.98);
}

let free = 2;
const queue: (() => void)[] = [];

/** Only so many answers are written for one person at a time. More requests than that wait here, or Claude turns them away. */
export async function inTurn<T>(ask: () => Promise<T>): Promise<T> {
  if (free > 0) free--;
  else await new Promise<void>((go) => queue.push(go));
  try {
    return await ask();
  } finally {
    const next = queue.shift();
    if (next) next();
    else free++;
  }
}

const GO_ON =
  "That was cut off before the end, so the paragraph it stopped in has been taken out. Write the rest of the report from exactly there, beginning with that paragraph. Repeat nothing that is above, and don't mention that this happened.";

/** Has a report written to the end. One that is cut off goes on where it stopped. Null when it never gets there. */
export async function inFull(claude: Sample, prompt: string, signal: AbortSignal, onText: (soFar: string) => void): Promise<string | null> {
  let text = "";
  for (let tries = 0; tries < 4; tries++) {
    const before = text;
    const input = before
      ? [{ role: "user" as const, content: prompt }, { role: "assistant" as const, content: before.trimEnd() }, { role: "user" as const, content: GO_ON }]
      : prompt;
    const more = await inTurn(() => claude(input, { modelTier: "complex", cache: false, signal, onText: (soFar) => onText(before + soFar.text) })).catch((e: unknown) => {
      if (before && (e as { code?: string } | null)?.code === "prompt_too_large") return null;
      throw e;
    });
    if (!more) return null;
    text = before + more.text;
    if (!more.truncated) return text;
    const end = text.lastIndexOf("\n\n");
    if (end <= before.length) return null;
    text = `${text.slice(0, end)}\n\n`;
  }
  return null;
}

let closed = false;

/** Null where the page can't ask Claude: outside of Claude, or once somebody has said no. */
export async function findClaude(): Promise<Sample | null> {
  if (closed) return null;
  try {
    return (await globalThis.claude?.use("sample")) ?? null;
  } catch {
    return null;
  }
}

/** These don't change until the page is opened again, so asking twice would only be a nuisance. */
const FOR_GOOD = new Set(["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed"]);

export function isClosed(code: string | undefined): boolean {
  if (code && FOR_GOOD.has(code)) closed = true;
  return closed;
}
