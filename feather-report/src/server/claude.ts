import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Prompt } from "../engine/prompts";
import { settings } from "./settings";

let client: Anthropic | undefined;
// A long chat takes many requests, so it's worth waiting out a busy minute.
const claude = () => (client ??= new Anthropic({ maxRetries: 5 }));

/** Why a report couldn't be written. The words for each are in orders.ts. */
export class WritingProblem extends Error {
  constructor(readonly code: "busy" | "key" | "refused" | "cut" | "rejected" | "broken") {
    super(code);
  }
}

/** Asks for a text and streams it, because a long answer to a long chat takes minutes. */
async function ask(model: string, prompt: Prompt, most: number, onText?: (soFar: string) => void, signal?: AbortSignal): Promise<{ text: string; whole: boolean }> {
  let text = "";
  const stream = claude().beta.messages.stream(
    {
      model,
      max_tokens: most,
      system: prompt.system,
      messages: [{ role: "user", content: prompt.user }],
      output_config: { effort: settings().effort },
      // If a safety check stops the first model, another one is asked instead of giving up. Haiku has no stand-in.
      ...(!/haiku/.test(model) && { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
    },
    { signal },
  );
  stream.on("text", (more) => {
    text += more;
    onText?.(text);
  });
  const { stop_reason: stop } = await stream.finalMessage();
  if (stop === "refusal") throw new WritingProblem("refused");
  if (stop === "model_context_window_exceeded") throw new WritingProblem("rejected");
  if (!text.trim()) throw new WritingProblem("cut");
  return { text, whole: stop !== "max_tokens" };
}

/** Streams a report. `onText` gets everything written so far. */
export async function write(prompt: Prompt, onText: (soFar: string) => void, signal?: AbortSignal): Promise<string> {
  try {
    const { text, whole } = await ask(settings().reportModel, prompt, 64_000, onText, signal);
    if (!whole) throw new WritingProblem("cut");
    return text;
  } catch (e) {
    throw explain(e);
  }
}

const TRIES = 3;

/** Reads one part of a long chat and takes notes on it. */
export async function takeNotes(prompt: Prompt): Promise<string> {
  for (let tries = 1; ; tries++) {
    try {
      return (await ask(settings().readingModel, prompt, 32_000)).text;
    } catch (e) {
      const problem = explain(e);
      // A request that was turned away has been tried again already. One that broke off halfway hasn't.
      const brokeOff = !(e instanceof WritingProblem) && (e as { status?: number }).status === undefined;
      if (!brokeOff || problem.code === "key" || tries === TRIES) throw problem;
      await new Promise((done) => setTimeout(done, 1500 * 4 ** (tries - 1)));
    }
  }
}

const Notes = z.object({ notes: z.array(z.string()) });

/** Asks the small model for one short remark per moment. Returns null if that didn't work: remarks are a nicety. */
export async function remark(prompt: Prompt, count: number): Promise<string[] | null> {
  try {
    const message = await claude().messages.parse({
      model: settings().notesModel,
      max_tokens: 4000,
      system: prompt.system,
      messages: [{ role: "user", content: prompt.user }],
      output_config: { effort: "low", format: zodOutputFormat(Notes) },
    });
    if (message.stop_reason !== "end_turn") return null;
    const notes = message.parsed_output?.notes;
    return notes?.length === count ? notes.map((n) => n.trim().slice(0, 200)) : null;
  } catch (e) {
    console.warn("No remarks this time:", e instanceof Error ? e.message : e);
    return null;
  }
}

function explain(e: unknown): WritingProblem {
  if (e instanceof WritingProblem) return e;
  // Error messages from the API can quote the request, so only the kind of error is logged.
  if (e instanceof Anthropic.APIError) {
    console.error(`Claude API error ${e.status ?? "(no status)"}: ${e.type ?? e.name} (request ${e.requestID ?? "unknown"})`);
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError || e.type === "billing_error") {
      return new WritingProblem("key");
    }
    if (e instanceof Anthropic.BadRequestError && /credit balance/i.test(e.message)) return new WritingProblem("key");
    if (e instanceof Anthropic.RateLimitError || e instanceof Anthropic.APIConnectionError || (e.status ?? 500) >= 500) {
      return new WritingProblem("busy");
    }
    return new WritingProblem(e instanceof Anthropic.BadRequestError ? "rejected" : "broken");
  }
  if (e instanceof Anthropic.AnthropicError && /authentication|credential/i.test(`${e.name} ${e.message}`)) {
    console.error("No working Claude credentials.");
    return new WritingProblem("key");
  }
  console.error("Writing failed:", e instanceof Error ? e.name : e);
  return new WritingProblem("broken");
}
