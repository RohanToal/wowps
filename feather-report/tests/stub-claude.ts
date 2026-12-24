import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * Stands in for the Claude API, so the whole app can be tested without a key or a bill.
 * It checks that requests have the shape the real one insists on.
 */
export type Mood = "well" | "refuses" | "runs-out" | "overloaded" | "bad-key" | "odd-notes";

export interface Stub {
  url: string;
  mood: Mood;
  report: string;
  /** Milliseconds between pieces of text. */
  pace: number;
  /** Declines requests with a message in them that this is true for. */
  declines: ((request: string) => boolean) | null;
  /** Turns down requests with more characters than this. */
  room: number;
  /** After this many streamed answers, it is overloaded. */
  stamina: number;
  /** This many streamed answers break off halfway. */
  hiccups: number;
  /** Streamed answers being written right now, and the most there ever were. */
  busy: { now: number; most: number };
  requests: Record<string, unknown>[];
  close(): Promise<void>;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function stubClaude(report: string, options: { port?: number; pace?: number } = {}): Promise<Stub> {
  const stub: Stub = {
    url: "",
    mood: "well",
    report,
    pace: options.pace ?? 0,
    declines: null,
    room: Infinity,
    stamina: Infinity,
    hiccups: 0,
    busy: { now: 0, most: 0 },
    requests: [],
    close: () => new Promise((done) => server.close(() => done())),
  };
  const server: Server = createServer((req, res) => void answer(stub, req, res));
  await new Promise<void>((ready) => server.listen(options.port ?? 0, "127.0.0.1", ready));
  stub.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return stub;
}

/** Numbers of the messages in a request, in the order they come in. */
export const numbersIn = (request: string): number[] => [...request.matchAll(/^#(\d+) /gm)].map((m) => Number(m[1]));

/** Asked for notes on part of a chat rather than for a report. */
export const isReading = (request: string): boolean => request.includes("<report_to_come>");

/** Notes that show which messages they were taken from, with two passages marked. */
export function notesOn(request: string): string {
  const seen = numbersIn(request);
  const middle = seen[Math.floor(seen.length / 2)];
  return `From #${seen[0]} to #${seen[seen.length - 1]} they talk about the dentist, the kids and who is late.\n\n[[${middle}-${middle + 3} | the middle of this part]]\n[[${seen[2]} | near its start]]`;
}

async function answer(stub: Stub, req: IncomingMessage, res: ServerResponse) {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const fail = (status: number, type: string, message: string) => {
    res.writeHead(status, { "content-type": "application/json", "x-should-retry": "false" });
    res.end(JSON.stringify({ type: "error", error: { type, message } }));
  };
  if (!req.url?.startsWith("/v1/messages")) return fail(404, "not_found_error", "No such place");
  if (!req.headers.authorization && !req.headers["x-api-key"]) return fail(401, "authentication_error", "missing key");
  const body = JSON.parse(raw) as Record<string, never> & {
    model: string;
    system: string;
    stream?: boolean;
    messages: { content: string }[];
    output_config?: { format?: unknown };
  };
  stub.requests.push({ ...body, beta: req.headers["anthropic-beta"] });
  if (stub.mood === "bad-key") return fail(401, "authentication_error", "invalid key");
  if (stub.mood === "overloaded") return fail(529, "overloaded_error", "Overloaded");
  for (const banned of ["temperature", "top_p", "top_k", "tool_choice"]) {
    if (banned in body) return fail(400, "invalid_request_error", `${banned} is not supported`);
  }

  const usage = { input_tokens: 1000, output_tokens: 500 };
  const message = { id: "msg_stub", type: "message", role: "assistant", model: body.model, stop_sequence: null, usage };

  const asked = body.messages[0].content;
  if (body.system.length + asked.length > stub.room) return fail(400, "invalid_request_error", "prompt is too long");
  if (body.stream && --stub.stamina < 0) return fail(529, "overloaded_error", "Overloaded");

  if (!body.stream) {
    const moments = asked.match(/<moment /g)?.length ?? 0;
    const notes = Array.from({ length: stub.mood === "odd-notes" ? 1 : moments }, (_, i) => `Hm. Number ${i + 1}.`);
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(
      JSON.stringify({ ...message, content: [{ type: "text", text: JSON.stringify({ notes }) }], stop_reason: "end_turn" }),
    );
  }

  stub.busy.most = Math.max(stub.busy.most, ++stub.busy.now);
  res.on("close", () => stub.busy.now--);
  res.writeHead(200, { "content-type": "text/event-stream" });
  const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  send("message_start", { message: { ...message, content: [], stop_reason: null } });
  send("content_block_start", { index: 0, content_block: { type: "thinking", thinking: "", signature: "" } });
  if (stub.pace) await wait(stub.pace * 60);
  send("content_block_delta", { index: 0, delta: { type: "signature_delta", signature: "stub" } });
  send("content_block_stop", { index: 0 });
  send("content_block_start", { index: 1, content_block: { type: "text", text: "" } });
  const refuses = stub.mood === "refuses" || stub.declines?.(asked);
  const whole = isReading(asked) ? notesOn(asked) : stub.report;
  const text = refuses ? "TITLE: No" : stub.mood === "runs-out" ? whole.slice(0, 900) : whole;
  const breaks = stub.hiccups > 0 && stub.hiccups-- > 0;
  for (let i = 0; i < text.length; i += 23) {
    if (res.destroyed) return;
    if (breaks && i > 40) {
      send("error", { error: { type: "overloaded_error", message: "Overloaded" } });
      return res.end();
    }
    send("content_block_delta", { index: 1, delta: { type: "text_delta", text: text.slice(i, i + 23) } });
    if (stub.pace) await wait(stub.pace);
  }
  send("content_block_stop", { index: 1 });
  const stop = refuses ? "refusal" : stub.mood === "runs-out" ? "max_tokens" : "end_turn";
  send("message_delta", { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 500 } });
  send("message_stop", {});
  res.end();
}
