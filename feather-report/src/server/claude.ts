import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { Prompt } from "../engine/prompts";
import { settings } from "./settings";

let client: Anthropic | undefined;
const claude = () => (client ??= new Anthropic());

/** Why a report couldn't be written. The words for each are in reports.ts. */
export class WritingProblem extends Error {
  constructor(readonly code: "busy" | "key" | "refused" | "cut" | "broken") {
    super(code);
  }
}

/** Streams a report. `onText` gets everything written so far. */
export async function write(prompt: Prompt, onText: (soFar: string) => void, signal?: AbortSignal): Promise<string> {
  const { reportModel, effort } = settings();
  let text = "";
  try {
    const stream = claude().beta.messages.stream(
      {
        model: reportModel,
        max_tokens: 64_000,
        system: prompt.system,
        messages: [{ role: "user", content: prompt.user }],
        output_config: { effort },
        // If a safety check stops the first model, another one is asked instead of giving up.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { signal },
    );
    stream.on("text", (more) => {
      text += more;
      onText(text);
    });
    const message = await stream.finalMessage();
    if (message.stop_reason === "refusal") throw new WritingProblem("refused");
    if (message.stop_reason === "max_tokens" || !text.trim()) throw new WritingProblem("cut");
    return text;
  } catch (e) {
    throw explain(e);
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
    if (e instanceof Anthropic.RateLimitError || e instanceof Anthropic.APIConnectionError || (e.status ?? 0) >= 500) {
      return new WritingProblem("busy");
    }
    return new WritingProblem("broken");
  }
  if (e instanceof Anthropic.AnthropicError && /authentication|credential/i.test(`${e.name} ${e.message}`)) {
    console.error("No working Claude credentials.");
    return new WritingProblem("key");
  }
  console.error("Writing failed:", e instanceof Error ? e.name : e);
  return new WritingProblem("broken");
}
