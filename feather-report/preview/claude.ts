/** The part of the page's own `window.claude` that the preview uses. It asks Claude on the account of whoever is looking. */
export interface Sample {
  (
    input: string,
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
