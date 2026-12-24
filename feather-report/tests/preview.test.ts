import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allAsks, FOLLOW_UP_IDS, sceneOf } from "@/engine/followups";
import { sampleChat, sampleDoc, sampleFollowUps, SAMPLES } from "@/engine/samples";
import type { NewOrder } from "@/shared";
import type { Backend } from "@/ui/backend";
import type { Sample } from "../preview/claude";
import { hrefOf, nameOf } from "../preview/places";
import { longChat } from "./helpers";
import { isReading, notesOn, numbersIn } from "./stub-claude";

const [love, quiz] = SAMPLES;
const chat = sampleChat(love);
const order: NewOrder = { writer: "frank", language: "English", context: "" };

/** Stands in for Claude on the page around the preview. */
const asked: { input: string; turns: number; options: { signal?: AbortSignal; modelTier?: string; cache?: boolean } }[] = [];
let answer: (onText: (text: string) => void, signal?: AbortSignal, soFar?: string) => Promise<{ text: string; truncated: boolean }>;
let notes: () => unknown;
/** What it does when it's asked to take notes on part of a long chat. */
let takeNotes: (input: string, signal?: AbortSignal) => Promise<{ text: string; truncated: boolean }>;
let busy = { now: 0, most: 0 };
const sample: Sample = Object.assign(
  async (given: Parameters<Sample>[0], options: Parameters<Sample>[1] = {}) => {
    const turns = typeof given === "string" ? [{ role: "user", content: given }] : given;
    const input = turns.map((t) => t.content).join("");
    asked.push({ input, turns: turns.length, options });
    busy.most = Math.max(busy.most, ++busy.now);
    try {
      if (isReading(input)) return await takeNotes(input, options.signal);
      return await answer((text) => options.onText?.({ text }), options.signal, turns.find((t) => t.role === "assistant")?.content);
    } finally {
      busy.now--;
    }
  },
  { json: async () => notes() },
);

let backend: Backend;
let ai = true;
beforeEach(async () => {
  asked.length = 0;
  answer = async (onText) => {
    onText(love.report.slice(0, 2000));
    return { text: love.report, truncated: false };
  };
  notes = () => ({ notes: [] });
  takeNotes = async (input) => {
    await new Promise((done) => setTimeout(done, 2));
    return { text: notesOn(input), truncated: false };
  };
  busy = { now: 0, most: 0 };
  delete sample.limits;
  globalThis.claude = { use: async () => sample };
  // What it remembers about being refused lasts as long as the page, so every test gets a new page.
  vi.resetModules();
  const { local } = await import("../preview/local");
  ai = true;
  backend = local(true, () => (ai = false));
});
afterEach(() => {
  globalThis.claude = undefined;
  vi.useRealTimers();
});

const finished = (id: string) =>
  vi.waitFor(async () => {
    const view = await backend.getReport(id);
    if (view.status === "waiting" || view.status === "writing") throw new Error("Not yet");
    return view;
  });
const why = async (work: Promise<unknown>) => work.then(() => "fine", (e: { code?: string }) => e.code ?? String(e));

describe("the preview, without a server", () => {
  it("writes a report with Claude and shows it", async () => {
    const id = await backend.order(await backend.saveChat(chat), order);
    const view = await finished(id);
    expect(view).toMatchObject({ status: "done", counted: false, mine: true, me: chat.me, messageCount: 193, chatGone: false });
    expect(view.doc!.title).toBe("You said it was fine, and he believed you");
    expect(asked).toHaveLength(1);
    expect(asked[0].options).toMatchObject({ modelTier: "complex", cache: false });
    // There's no separate place for the instructions here, so they go in front.
    expect(asked[0].input).toMatch(/pigeon/);
    expect(asked[0].input).toContain("#1 ");
    expect(await backend.listChats()).toMatchObject([{ title: chat.title, total: 193, reports: [{ id, status: "done" }] }]);
  });

  it("orders every follow-up, with its answers and what came before", async () => {
    const chatId = await backend.saveChat(chat);
    await finished(await backend.order(chatId, order));
    const other = await backend.saveChat(sampleChat(quiz));
    for (const about of FOLLOW_UP_IDS) {
      const asks = allAsks(about, sceneOf(chat, true));
      const answers = asks.map((a) => ({ ask: a.id, picks: [], words: `Words for ${a.id}` }));
      const id = await backend.order(chatId, { ...order, writer: "bruce", about, answers: answers as never, with: [other] });
      expect(await finished(id)).toMatchObject({ status: "done", about, writer: "bruce", chatIds: about === "across" ? [chatId, other] : [chatId] });
      const sent = asked[asked.length - 1].input;
      for (const a of asks.filter((a) => a.words)) expect(sent).toContain(`Words for ${a.id}`);
      expect(sent).toContain("<earlier_report");
    }
  });

  describe("with a chat too long for one request", () => {
    const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
    const readings = () => asked.filter((a) => isReading(a.input));
    const read = () => readings().flatMap((a) => numbersIn(a.input)).sort((a, b) => a - b);
    const size = (text: string) => new TextEncoder().encode(text).length;

    it("reads every message, two parts at a time, and never sends more than the page may", async () => {
      const long = longChat(40_000);
      const view = await finished(await backend.order(await backend.saveChat(long), order));
      expect(read()).toEqual(upTo(40_000));
      expect(busy.most).toBe(2);
      for (const { input } of asked) expect(size(input)).toBeLessThan(256 * 1024);
      expect(new Set(readings().map((a) => a.options.modelTier))).toEqual(new Set(["default"]));
      const written = asked.filter((a) => !isReading(a.input));
      expect(written).toHaveLength(1);
      expect(written[0].options.modelTier).toBe("complex");
      expect(written[0].input.match(/<notes part=/g)).toHaveLength(readings().length);
      expect(view).toMatchObject({ status: "done", messageCount: 40_000, progress: null, doc: { read: { parts: readings().length, missed: [] } } });
    });

    it("does so for messages in any script, and when it may send less than usual", async () => {
      const line = "그래서 내가 그날 무슨 일이 있었는지 다시 한번 이야기해 볼게, 정말 중요한 얘기니까 끝까지 들어 줘 🙏🏽. ".repeat(6);
      const long = { ...chat, messages: Array.from({ length: 3000 }, (_, i) => ({ who: i % 2, at: Date.UTC(2025, 0, 1) + i * 3_600_000, text: line + i, kind: "text" as const })) };
      sample.limits = async () => ({ maxPromptBytes: 128 * 1024 });
      await finished(await backend.order(await backend.saveChat(long), order));
      expect(read()).toEqual(upTo(3000));
      for (const n of [1, 1500, 3000]) expect(readings().some((a) => a.input.includes(`${line}${n - 1}\n`))).toBe(true);
      for (const { input } of asked) expect(size(input)).toBeLessThan(128 * 1024);
    });

    it("reads it all again for every follow-up, with that question in mind", async () => {
      const chatId = await backend.saveChat(longChat(9000));
      await finished(await backend.order(chatId, order));
      asked.length = 0;
      await finished(await backend.order(chatId, { ...order, about: "question", answers: [{ ask: "question", picks: [], words: "Who is always late?" }] as never }));
      expect(read()).toEqual(upTo(9000));
      for (const { input } of readings()) expect(input).toContain("Who is always late?");
    });

    it("says how far it has got", async () => {
      const waiting: (() => void)[] = [];
      takeNotes = (input) => new Promise((done) => waiting.push(() => done({ text: notesOn(input), truncated: false })));
      const id = await backend.order(await backend.saveChat(longChat(20_000)), order);
      const progress = async () => (await backend.getReport(id)).progress;
      await vi.waitFor(() => expect(waiting).toHaveLength(2));
      expect(await progress()).toEqual({ read: 0, until: 0 });
      // The second part is done before the first: it counts, but nobody has got that far yet.
      waiting[1]();
      await vi.waitFor(async () => expect((await progress())!.read).toBeGreaterThan(3000));
      expect((await progress())!.until).toBe(0);
      waiting[0]();
      await vi.waitFor(async () => expect((await progress())!.until).toBeGreaterThan(0));
      let next = 2;
      await vi.waitFor(async () => {
        while (next < waiting.length) waiting[next++]();
        expect((await backend.getReport(id)).status).toBe("done");
      });
    });

    it("goes on where it stopped, also after the page was closed", async () => {
      const chatId = await backend.saveChat(longChat(30_000));
      let left = 3;
      takeNotes = async (input) => (left-- > 0 ? { text: notesOn(input), truncated: false } : Promise.reject({ code: "rate_limited", reason: "usage_limit" }));
      const id = await backend.order(chatId, order);
      const stopped = await finished(id);
      expect(stopped).toMatchObject({ status: "failed", problem: expect.stringContaining("limit of your Claude plan") });
      const before = stopped.progress!.read;
      expect(before).toBeGreaterThan(9000);
      asked.length = 0;
      left = Infinity;
      await backend.retry(id);
      const view = await finished(id);
      expect(view.status).toBe("done");
      expect(readings().flatMap((a) => numbersIn(a.input))).toHaveLength(30_000 - before);
      expect(asked.at(-1)!.input.match(/<notes part=/g)).toHaveLength(view.doc!.read!.parts);
    });

    it("says what Claude wouldn't read, and can be ordered again as a new report", async () => {
      takeNotes = async (input) => (/^#10000 /m.test(input) ? Promise.reject({ code: "refused" }) : { text: notesOn(input), truncated: false });
      const chatId = await backend.saveChat(longChat(20_000));
      const id = await backend.order(chatId, order);
      const view = await finished(id);
      expect(view.status).toBe("done");
      expect(view.doc!.read!.missed).toHaveLength(1);
      takeNotes = async (input) => ({ text: notesOn(input), truncated: false });
      const again = await backend.again(id);
      expect((await finished(again)).doc!.read!.missed).toEqual([]);
      expect((await backend.getChat(chatId)).reports.map((r) => r.id)).toEqual([id, again]);
    });

    it("stops reading when the report is deleted", async () => {
      takeNotes = (_, signal) => new Promise((_done, fail) => signal!.addEventListener("abort", () => fail({ code: "cancelled" })));
      const id = await backend.order(await backend.saveChat(longChat(30_000)), order);
      await vi.waitFor(() => expect(asked).toHaveLength(2));
      await backend.deleteReport(id);
      await new Promise((r) => setTimeout(r, 30));
      expect(asked).toHaveLength(2);
      expect(await why(backend.getReport(id))).toBe("no-report");
    });

    it("keeps to two requests at a time with two reports on the go", async () => {
      const chatId = await backend.saveChat(longChat(20_000));
      const ids = [await backend.order(chatId, order), await backend.order(chatId, { ...order, writer: "margot" })];
      for (const id of ids) expect((await finished(id)).status).toBe("done");
      expect(busy.most).toBe(2);
      expect(read()).toHaveLength(40_000);
    });
  });

  it("counts instead when Claude isn't there", async () => {
    globalThis.claude = undefined;
    const view = await finished(await backend.order(await backend.saveChat(chat), order));
    expect(view).toMatchObject({ status: "done", counted: true });
    expect(view.doc!.blocks.length).toBeGreaterThan(8);
  });

  it("takes no for an answer, and counts the next time", async () => {
    answer = async () => Promise.reject({ code: "not_granted", message: "no" });
    const id = await backend.order(await backend.saveChat(chat), order);
    expect(await finished(id)).toMatchObject({ status: "failed", problem: expect.stringContaining("wasn't allowed") });
    expect(ai).toBe(false);
    await backend.retry(id);
    expect(await finished(id)).toMatchObject({ status: "done", counted: true, problem: null });
    expect(asked).toHaveLength(1);
  });

  it.each([
    [{ code: "rate_limited", reason: "usage_limit" }, "limit of your Claude plan"],
    [{ code: "rate_limited" }, "buried"],
    [{ code: "session_expired" }, "signed out"],
    [{ code: "refused" }, "wouldn't write about it"],
    [{ code: "upstream_error" }, "Something broke"],
  ])("says what went wrong: %o", async (problem, words) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    answer = async () => Promise.reject(problem);
    const id = await backend.order(await backend.saveChat(chat), order);
    expect(await finished(id)).toMatchObject({ status: "failed", problem: expect.stringContaining(words) });
    answer = async () => ({ text: love.report, truncated: false });
    await backend.retry(id);
    expect(await finished(id)).toMatchObject({ status: "done", counted: false });
  });

  it("goes on with a report that was cut off, from the paragraph it stopped in", async () => {
    const whole = love.report;
    const shown: string[] = [];
    answer = async (onText, _signal, soFar = "") => {
      const rest = whole.slice(soFar ? soFar.length + 2 : 0);
      onText(rest.slice(0, 500));
      shown.push(soFar);
      return { text: rest.slice(0, 2500), truncated: rest.length > 2500 };
    };
    const view = await finished(await backend.order(await backend.saveChat(chat), order));
    expect(view).toMatchObject({ status: "done", counted: false });
    expect(asked.map((a) => a.turns)).toEqual([1, 3, 3, 3].slice(0, asked.length));
    expect(asked.length).toBeGreaterThan(2);
    // Nothing is lost and nothing is there twice.
    expect(view.doc!.blocks).toEqual(sampleDoc(love).blocks);
    expect(view.doc!.next).toHaveLength(3);
    for (const soFar of shown.slice(1)) expect(whole.startsWith(soFar)).toBe(true);
  });

  it.each([
    ["it never gets to the end", async () => ({ text: love.report.slice(0, 3000), truncated: true })],
    ["there is nothing to go on from", async () => ({ text: "TITLE: You said", truncated: true })],
    [
      "there is no room left to go on",
      async (_onText: unknown, _signal?: AbortSignal, soFar?: string) => {
        if (soFar) throw { code: "prompt_too_large" };
        return { text: love.report.slice(0, 3000), truncated: true };
      },
    ],
  ])("doesn't pass off half a report as a whole one when %s", async (_, half) => {
    answer = half;
    expect(await finished(await backend.order(await backend.saveChat(chat), order))).toMatchObject({ status: "failed", problem: expect.stringContaining("cut off") });
    expect(asked.length).toBeLessThan(5);
  });

  it("stops asking when the report is deleted", async () => {
    let stopped = false;
    answer = (_, signal) => new Promise((_done, fail) => signal!.addEventListener("abort", () => fail({ code: "cancelled" }) ?? (stopped = true)));
    const chatId = await backend.saveChat(chat);
    const id = await backend.order(chatId, order);
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    await backend.deleteReport(id);
    expect(stopped).toBe(true);
    await new Promise((r) => setTimeout(r, 20));
    expect(await why(backend.getReport(id))).toBe("no-report");
    expect((await backend.getChat(chatId)).reports).toEqual([]);
  });

  it("shows remarks while it writes, if there's one for each moment", async () => {
    let finish = () => {};
    answer = () => new Promise((done) => (finish = () => done({ text: love.report, truncated: false })));
    const chatId = await backend.saveChat(chat);
    notes = () => ({ notes: ["Only one"] });
    const a = await backend.order(chatId, { ...order, writer: "margot" });
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 20));
    expect((await backend.getReport(a)).mutters).toEqual([]);
    finish();
    await finished(a);
    const b = await backend.order(chatId, order);
    // Frank has a few of his own.
    await vi.waitFor(async () => expect((await backend.getReport(b)).mutters.length).toBeGreaterThan(3));
    finish();
    expect((await finished(b)).mutters).toEqual([]);
  });

  it("deletes what has run out, and a chat takes its reports along", async () => {
    const [a, b, unused] = [await backend.saveChat(chat), await backend.saveChat(sampleChat(quiz)), await backend.saveChat(chat)];
    const first = await backend.order(a, order);
    await finished(first);
    const across = await backend.order(a, { ...order, about: "across", with: [b] });
    await finished(across);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 8 * 86_400_000 });
    await backend.me();
    expect(Object.fromEntries((await backend.listChats()).map((c) => [c.id, c.expires]))).toEqual({ [a]: null, [b]: null });
    expect(await why(backend.getChat(unused))).toBe("no-chat");
    expect(await why(backend.order(a, order))).toBe("expired");
    expect(await backend.getReport(first)).toMatchObject({ status: "done", chatGone: true });
    await backend.deleteChat(b);
    expect(await why(backend.getReport(across))).toBe("no-report");
    expect(await why(backend.getReport(first))).toBe("fine");
    await backend.deleteEverything();
    expect(await backend.listChats()).toEqual([]);
  });
});

describe("addresses in the preview", () => {
  it("are plain names, and lead back to the same place", () => {
    const pages = ["/", "/setup", "/chats", "/faq", "/privacy", "/follow-ups", "/chats/abc23", "/chats/abc23#next", "/chats/abc23/numbers", "/r/abc23"];
    pages.push(...FOLLOW_UP_IDS.flatMap((id) => [`/follow-ups#${id}`, `/chats/abc23/next?about=${id}`]));
    pages.push(...SAMPLES.map((s) => `/samples/${s.slug}`), ...sampleFollowUps().map((s) => `/samples/${s.slug}/${s.about}`));
    for (const page of pages) {
      expect(nameOf(page)).toMatch(/^[a-zA-Z0-9-]*$/);
      expect(nameOf(page)).not.toMatch(/^(settings|sidebar|customize|upgrade|downloads|comment-.*)$/);
      expect(hrefOf(nameOf(page))).toBe(page);
    }
    expect(new Set(pages.map(nameOf)).size).toBe(pages.length);
    for (const nonsense of ["nope", "chat-", "report", "next-abc-nope", "sample-nobody", "/etc/passwd"]) expect(hrefOf(nonsense)).toMatch(/^\//);
  });
});
