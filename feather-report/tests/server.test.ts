import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FOLLOW_UP_IDS } from "@/engine/followups";
import { SAMPLES, sampleChat } from "@/engine/samples";
import { pack, packMore, unpack, unpackMore } from "@/engine/wire";
import { addMessages, chatNumbers, deleteChat, describeChat, listChats, openChat, saveChat, tidy } from "@/server/chats";
import { closeDb, one, run } from "@/server/db";
import { writeReport } from "@/server/desk";
import { allowUpload, spend } from "@/server/limits";
import { deleteReport, orderReport, retryReport, shareReport, viewReport } from "@/server/reports";
import { digest, seal, unseal } from "@/server/seal";
import { deleteOwner, emailOf, newCode, newOwner, newSession, ownerOf, readEmail, redeemCode } from "@/server/visitors";
import { stubClaude, type Stub } from "./stub-claude";

const DAY = 86_400_000;
const [love, quiz] = SAMPLES;
const chat = sampleChat(love);
const order = { writer: "frank", language: "English" };

let dir: string;
let stub: Stub;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "feather-"));
  stub = await stubClaude(love.report);
  // This machine's own Claude settings must not leak into the tests.
  for (const name of Object.keys(process.env)) if (name.startsWith("ANTHROPIC_")) vi.stubEnv(name, undefined);
  vi.stubEnv("DATABASE_URL", `file:${join(dir, "test.db")}`);
  vi.stubEnv("ANTHROPIC_CONFIG_DIR", dir);
  vi.stubEnv("ANTHROPIC_BASE_URL", stub.url);
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.stubEnv("LIMIT_PER_VISITOR", "50");
  vi.stubEnv("LIMIT_PER_ADDRESS", "500");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterAll(async () => {
  await closeDb();
  await stub.close();
  rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => {
  stub.mood = "well";
  stub.report = love.report;
  stub.requests = [];
});
afterEach(() => vi.unstubAllGlobals());

const code = async (promise: Promise<unknown>) =>
  promise.then(
    () => "fine",
    (e: { code?: string }) => e.code ?? String(e),
  );
const start = async () => {
  const owner = await newOwner();
  return { owner, chatId: await saveChat(owner, chat) };
};

describe("storage", () => {
  it("keeps nothing readable on disk", async () => {
    await start();
    await closeDb();
    const disk = readFileSync(join(dir, "test.db")).toString("latin1");
    for (const word of ["porto", "lasagne", "Nora", "Eli"]) expect(disk).not.toContain(word);
    expect(statSync(join(dir, "secret")).mode & 0o077).toBe(0);
  });
  it("ties each sealed value to its place", () => {
    const sealed = seal("a", { x: 1 });
    expect(unseal("a", sealed)).toEqual({ x: 1 });
    expect(() => unseal("b", sealed)).toThrow();
  });
  it("gives a chat back whole, and only to its owner", async () => {
    const { owner, chatId } = await start();
    expect((await openChat(chatId, owner)).messages).toEqual(chat.messages);
    expect(await code(openChat(chatId, await newOwner()))).toBe("no-chat");
    expect(await code(describeChat(chatId, "someone else"))).toBe("no-chat");
    expect((await chatNumbers(chatId, owner)).stats.total).toBe(193);
  });
});

describe("chats sent by a browser", () => {
  it("survive the trip", () => {
    const back = unpack(JSON.parse(JSON.stringify(pack(chat))));
    expect(back.messages).toEqual(chat.messages);
    expect(back.people.map((p) => p.name)).toEqual(["Eli", "Nora"]);
  });
  it.each([
    ["nonsense", null],
    ["one person", { ...pack(chat), people: [["Eli"]] }],
    ["a speaker who doesn't exist", { ...pack(chat), messages: [[Date.UTC(2026, 0, 1), 7, "hi"]] }],
    ["a time that isn't one", { ...pack(chat), messages: [["today", 0, "hi"]] }],
    ["an unknown kind of message", { ...pack(chat), messages: [[Date.UTC(2026, 0, 1), 0, "hi", "<script>"]] }],
  ])("are refused when they contain %s", (_, input) => {
    expect(() => unpack(input)).toThrow();
  });
});

describe("a report", () => {
  it("is written, saved and shown to its owner only", async () => {
    const { owner, chatId } = await start();
    const id = await orderReport(owner, chatId, order, "1.2.3.4");
    expect((await viewReport(id, owner)).view.status).toBe("waiting");
    await writeReport(id);
    const { view } = await viewReport(id, owner);
    expect(view).toMatchObject({ status: "done", mine: true, counted: false, chatIds: [chatId], chatGone: false });
    expect(view.doc!.title).toBe("You said it was fine, and he believed you");
    expect(view.doc!.next).toHaveLength(3);
    expect(view.doc!.blocks.filter((b) => b.type === "exhibit").length).toBeGreaterThan(8);

    expect(await code(viewReport(id, null))).toBe("no-report");
    expect(await code(shareReport(id, "someone else", true))).toBe("no-report");
    await shareReport(id, owner, true);
    const shared = (await viewReport(id, null)).view;
    expect(shared).toMatchObject({ mine: false, chatIds: [], mutters: [] });
    expect(shared.doc!.title).toBe(view.doc!.title);
    await shareReport(id, owner, false);
    expect(await code(viewReport(id, null))).toBe("no-report");
  });

  it("asks Claude in the way the API wants", async () => {
    const { owner, chatId } = await start();
    await writeReport(await orderReport(owner, chatId, order, "a"));
    const [notes, report] = [...stub.requests].sort((a, b) => Number(Boolean(a.stream)) - Number(Boolean(b.stream)));
    expect(report).toMatchObject({
      model: "claude-opus-5-6",
      stream: true,
      fallbacks: "default",
      output_config: { effort: "medium" },
    });
    expect(report.beta).toContain("server-side-fallback-2026-07-01");
    expect(report).not.toHaveProperty("temperature");
    expect(notes).toMatchObject({ model: "claude-haiku-5-5", output_config: { effort: "low" } });
    expect(notes).not.toHaveProperty("fallbacks");
  });

  it("passes on a question, a note and what earlier reports said", async () => {
    const { owner, chatId } = await start();
    await writeReport(await orderReport(owner, chatId, order, "a"));
    stub.requests = [];
    const asked = {
      writer: "margot",
      language: "Español",
      about: "question",
      answers: [
        { ask: "question", words: "Does he love me?" },
        { ask: "guess", words: "I think so" },
        { ask: "off", picks: ["We live together"], words: "We moved in together in May." },
      ],
    };
    const id = await orderReport(owner, chatId, asked, "a");
    await writeReport(id);
    const sent = JSON.stringify(stub.requests.find((r) => r.stream));
    for (const part of ["Does he love me?", "I think so", "We live together", "We moved in together in May.", "Write in Español", "Margot", "<earlier_report", "HE SENDS DOGS"]) {
      expect(sent).toContain(part);
    }
    expect((await viewReport(id, owner)).view).toMatchObject({ about: "question", asked: "Does he love me?" });
  });

  it("shows remarks on real messages while it is being written", async () => {
    const { owner, chatId } = await start();
    const id = await orderReport(owner, chatId, order, "a");
    stub.pace = 8;
    const writing = writeReport(id);
    await vi.waitFor(async () => {
      const { view } = await viewReport(id, owner);
      expect(view.status).toBe("writing");
      expect(view.mutters.length).toBeGreaterThan(3);
      expect(view.mutters[0]).toMatchObject({ note: "Hm. Number 1." });
      expect(view.mutters[0].messages[0].text).toBe(chat.messages[0].text);
      expect(view.doc!.title).toBeTruthy();
    }, 8000);
    stub.pace = 0;
    await writing;
    expect((await viewReport(id, owner)).view.status).toBe("done");
  }, 20_000);

  it("falls back to built-in remarks when the small model answers oddly", async () => {
    stub.mood = "odd-notes";
    const { owner, chatId } = await start();
    const id = await orderReport(owner, chatId, order, "a");
    await writeReport(id);
    const row = await one("SELECT mutters FROM reports WHERE id = ?", id);
    expect(JSON.stringify(unseal(`report:${id}:mutters`, row!.mutters))).toContain("So this is how it started.");
  });

  it.each([
    ["refuses", "wouldn't write about it"],
    ["runs-out", "cut off"],
    ["overloaded", "buried"],
    ["bad-key", "API key"],
  ] as const)("fails kindly when Claude %s, and can be tried again for free", async (mood, words) => {
    stub.mood = mood;
    const { owner, chatId } = await start();
    const id = await orderReport(owner, chatId, order, "a");
    await writeReport(id);
    const failed = (await viewReport(id, owner)).view;
    expect(failed.status).toBe("failed");
    expect(failed.problem).toContain(words);
    stub.mood = "well";
    await retryReport(id, owner);
    await writeReport(id);
    expect((await viewReport(id, owner)).view.status).toBe("done");
  }, 20_000);

  it("is written once, even when two workers pick it up", async () => {
    const { owner, chatId } = await start();
    const id = await orderReport(owner, chatId, order, "a");
    await Promise.all([writeReport(id), writeReport(id), writeReport(id)]);
    expect(stub.requests.filter((r) => r.stream)).toHaveLength(1);
  });

  it("starts again after a crash, and gives up in the end", async () => {
    const { owner, chatId } = await start();
    const id = await orderReport(owner, chatId, order, "a");
    await run("UPDATE reports SET status = 'writing', tries = 1, beat = ? WHERE id = ?", Date.now() - 5 * 60_000, id);
    expect((await viewReport(id, owner)).needsHelp).toBe(true);
    await writeReport(id);
    expect((await viewReport(id, owner)).view.status).toBe("done");

    const stuck = await orderReport(owner, chatId, order, "a");
    await run("UPDATE reports SET status = 'writing', tries = 4, beat = ? WHERE id = ?", Date.now() - 5 * 60_000, stuck);
    const { view, needsHelp } = await viewReport(stuck, owner);
    expect([view.status, needsHelp]).toEqual(["failed", false]);
  });

  it("counts instead of writing when there is no key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", undefined);
    const { owner, chatId } = await start();
    const id = await orderReport(owner, chatId, order, "a");
    await writeReport(id);
    const { view } = await viewReport(id, owner);
    expect(view).toMatchObject({ status: "done", counted: true });
    expect(view.doc!.dek).toContain("Nobody has read this chat yet");
    expect(stub.requests).toHaveLength(0);
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  });
});

describe("every report by every writer", () => {
  it.each(["frank", "margot", "bruce"] as const)("can be ordered from %s straight away, for nothing, and arrives whole", async (writer) => {
    // Left over from a version that charged. It must not lock anything again.
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    const { owner, chatId } = await start();
    const second = await saveChat(owner, sampleChat(quiz));
    for (const about of [undefined, ...FOLLOW_UP_IDS]) {
      const answers = [{ ask: "question", words: "Does he love me?" }];
      const id = await orderReport(owner, chatId, { writer, language: "English", about, answers, with: [second] }, "a");
      await writeReport(id);
      const { view } = await viewReport(id, owner);
      expect(view, about).toMatchObject({ status: "done", writer, about: about ?? null, chatIds: about === "across" ? [chatId, second] : [chatId] });
      expect(JSON.stringify(view.doc)).toContain("out buying flour");
      expect(view.doc!.blocks.at(-1)!.type).toBe("verdict");
      expect(Boolean(view.asked)).toBe(Boolean(about));
    }
    expect((await describeChat(chatId, owner)).reports).toHaveLength(FOLLOW_UP_IDS.length + 1);
    vi.stubEnv("STRIPE_SECRET_KEY", undefined);
  }, 30_000);

  it("works without any AI too", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", undefined);
    const { owner, chatId } = await start();
    const second = await saveChat(owner, sampleChat(quiz));
    const titles = new Set<string>();
    for (const about of FOLLOW_UP_IDS) {
      const id = await orderReport(owner, chatId, { writer: "margot", about, answers: [{ ask: "question", words: "Does he love me?" }], with: [second] }, "a");
      await writeReport(id);
      const { view } = await viewReport(id, owner);
      expect(view, about).toMatchObject({ status: "done", counted: true });
      titles.add(view.title);
    }
    expect(titles.size).toBe(FOLLOW_UP_IDS.length);
    expect(stub.requests).toHaveLength(0);
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  }, 30_000);

  it("says what is missing instead of guessing", async () => {
    const { owner, chatId } = await start();
    expect(await code(orderReport(owner, chatId, { ...order, about: "question" }, "a"))).toBe("no-answer");
    expect(await code(orderReport(owner, chatId, { ...order, about: "nonsense" }, "a"))).toBe("unknown-report");
    expect(await code(orderReport(owner, chatId, { ...order, about: "across", with: [chatId] }, "a"))).toBe("one-chat");
    expect((await describeChat(chatId, owner)).reports).toHaveLength(0);
  });
});

describe("someone who doesn't always feel safe", () => {
  it("is remembered by the next writer, and by nobody the report is shared with", async () => {
    const { owner, chatId } = await start();
    const id = await orderReport(owner, chatId, { ...order, about: "stay", answers: [{ ask: "safe", picks: ["Not always"] }] }, "a");
    await writeReport(id);
    await shareReport(id, owner, true);
    expect((await viewReport(id, owner)).view.unsafe).toBe(true);
    expect((await viewReport(id, null)).view.unsafe).toBe(false);
    await writeReport(await orderReport(owner, chatId, { ...order, writer: "bruce", about: "love" }, "a"));
    expect(JSON.stringify(stub.requests.filter((r) => r.stream).at(-1))).toContain("Do you feel safe with them? Not always");
  });
});

describe("a report across chats", () => {
  const across = async () => {
    const owner = await newOwner();
    const [a, b, c] = [await saveChat(owner, chat), await saveChat(owner, sampleChat(quiz)), await saveChat(owner, chat)];
    const id = await orderReport(owner, a, { ...order, about: "across", with: [b], answers: [{ ask: "off", words: "I moved to Leeds" }] }, "a");
    await writeReport(id);
    return { owner, a, b, c, id };
  };
  const lastRequest = () => JSON.stringify(stub.requests.filter((r) => r.stream).at(-1));

  it("reads them all, and stands under each of them", async () => {
    const { owner, a, b, c, id } = await across();
    const sent = lastRequest();
    expect(sent).toContain(chat.title);
    expect(sent).toContain("Quizteama Aguilera");
    const { view } = await viewReport(id, owner);
    expect(view).toMatchObject({ chatIds: [a, b], messageCount: chat.messages.length + sampleChat(quiz).messages.length, me: 0 });
    expect(view.chats).toHaveLength(2);
    const reports = Object.fromEntries((await listChats(owner)).map((s) => [s.id, s.reports.map((r) => r.id)]));
    expect(reports).toEqual({ [a]: [id], [b]: [id], [c]: [] });
  });

  it("keeps what was said about one chat out of reports about another", async () => {
    const { owner, a, b } = await across();
    await writeReport(await orderReport(owner, a, { ...order, about: "even" }, "a"));
    expect(lastRequest()).not.toContain("<earlier_report");
    expect(lastRequest()).not.toContain("I moved to Leeds");
    expect(await describeChat(a, owner)).toMatchObject({ told: [] });
    // The other way round it is welcome: whoever reads both may know what was said about each.
    await writeReport(await orderReport(owner, b, { ...order, about: "across", with: [a] }, "a"));
    expect(lastRequest()).toContain("I moved to Leeds");
    expect(lastRequest().match(/<earlier_report/g)).toHaveLength(2);
  });

  it("won't touch someone else's chat, or more than five", async () => {
    const { owner, a } = await across();
    const stranger = await start();
    expect(await code(orderReport(owner, a, { ...order, about: "across", with: [stranger.chatId] }, "a"))).toBe("no-chat");
    const six = await Promise.all(Array.from({ length: 5 }, () => saveChat(owner, chat)));
    expect(await code(orderReport(owner, a, { ...order, about: "across", with: six }, "a"))).toBe("many-chats");
    expect(await code(orderReport(owner, a, { ...order, about: "across", with: six.slice(1) }, "a"))).toBe("fine");
  });

  it("goes when either chat is deleted, and stays when messages run out", async () => {
    const { owner, a, b, id } = await across();
    await run("UPDATE chats SET expires = ? WHERE id = ?", Date.now() - 1, b);
    await tidy();
    expect((await viewReport(id, owner)).view).toMatchObject({ status: "done", chatGone: true });
    expect(await code(orderReport(owner, a, { ...order, about: "across", with: [b] }, "a"))).toBe("expired");
    await deleteChat(b, owner);
    expect(await code(viewReport(id, owner))).toBe("no-report");
    expect((await listChats(owner)).find((s) => s.id === a)!.reports).toEqual([]);
    expect(await one("SELECT 1 AS x FROM readings WHERE report = ?", id)).toBeUndefined();
  });
});

describe("limits", () => {
  it("stops at the daily number and spends nothing on a refusal", async () => {
    const mine = { key: "t:mine", most: 2, message: "enough" };
    const shared = { key: "t:shared", most: 100, message: "enough" };
    await spend([mine, shared]);
    await spend([mine, shared]);
    expect(await code(spend([mine, shared]))).toBe("limit");
    expect(Number((await one("SELECT count FROM uses WHERE key = 't:shared'"))!.count)).toBe(2);
  });
  it("takes so many chats a day from one address", async () => {
    vi.stubEnv("LIMIT_PER_ADDRESS", "2");
    try {
      await allowUpload("203.0.113.9");
      await allowUpload("203.0.113.9");
      expect(await code(allowUpload("203.0.113.9"))).toBe("limit");
      expect(await code(allowUpload("203.0.113.10"))).toBe("fine");
    } finally {
      vi.stubEnv("LIMIT_PER_ADDRESS", "500");
    }
  });

  it("writes five reports at once for one person, and not six", async () => {
    const { owner, chatId } = await start();
    for (let i = 0; i < 5; i++) await orderReport(owner, chatId, order, "a");
    expect(await code(orderReport(owner, chatId, order, "a"))).toBe("busy");
  });
});

describe("deleting", () => {
  it("empties a chat a week after its last report, and keeps the report", async () => {
    const { owner, chatId } = await start();
    const id = await orderReport(owner, chatId, order, "a");
    await writeReport(id);
    expect((await tidy(Date.now() + 6 * DAY)).emptied).toBe(0);
    await tidy(Date.now() + 8 * DAY);
    const [summary] = await listChats(owner);
    expect(summary).toMatchObject({ expires: null, total: 193 });
    expect((await describeChat(chatId, owner)).people).toEqual([]);
    expect(await code(openChat(chatId, owner))).toBe("expired");
    expect(await code(orderReport(owner, chatId, order, "a"))).toBe("expired");
    const { view } = await viewReport(id, owner);
    expect(view.chatGone).toBe(true);
    expect(view.doc!.blocks.length).toBeGreaterThan(20);
  });
  it("removes a chat nobody ordered a report for after two days", async () => {
    const { owner, chatId } = await start();
    await tidy(Date.now() + 1.9 * DAY);
    expect(await listChats(owner)).toHaveLength(1);
    await run("UPDATE chats SET expires = ? WHERE id = ?", Date.now() - 1, chatId);
    expect(await code(openChat(chatId, owner))).toBe("expired"); // before any cleaning has run
    await tidy();
    expect(await listChats(owner)).toHaveLength(0);
  });
  it("removes a chat, a report or everything when asked", async () => {
    const { owner, chatId } = await start();
    const id = await orderReport(owner, chatId, order, "a");
    await deleteReport(id, owner);
    expect(await code(viewReport(id, owner))).toBe("no-report");
    await orderReport(owner, chatId, order, "a");
    await deleteChat(chatId, "someone else");
    expect(await listChats(owner)).toHaveLength(1);
    await deleteChat(chatId, owner);
    expect(await listChats(owner)).toHaveLength(0);
    const token = await newSession(owner);
    await deleteOwner(owner);
    expect(await ownerOf(token)).toBeNull();
  });
});

describe("another export of the same chat", () => {
  const [first, last] = [chat.messages[0].at, chat.messages.at(-1)!.at];
  const exported = (...extra: [at: number, from: string, text: string][]) =>
    unpackMore(
      JSON.parse(
        JSON.stringify(
          packMore({
            source: "whatsapp",
            title: chat.title,
            messages: [
              ...chat.messages.map(({ who, ...m }) => ({ ...m, from: chat.people[who].aliases[0] })),
              ...extra.map(([at, from, text]) => ({ at, from, text, kind: "text" as const })),
            ],
          }),
        ),
      ),
    );

  it("adds what is new at either end, and only that", async () => {
    const { owner, chatId } = await start();
    const more = exported([last + 60_000, "Nora", "where's the flour"], [first - 86_400_000, "Eli", "is this the right number"]);
    expect(await addMessages(chatId, owner, more)).toEqual({ added: 2 });
    expect(await describeChat(chatId, owner)).toMatchObject({ total: 195, from: first - 86_400_000, to: last + 60_000 });
    expect(await code(addMessages(chatId, owner, more))).toBe("nothing-new");
    const other = { ...more, title: "Sam", messages: more.messages.map((m) => ({ ...m, from: m.from === "Eli" ? "Sam" : m.from, text: `${m.text} in another chat altogether` })) };
    expect(await code(addMessages(chatId, owner, other))).toBe("other-chat");
  });

  it("doesn't pass off older messages as news", async () => {
    const { owner, chatId } = await start();
    await writeReport(await orderReport(owner, chatId, order, "a"));
    await addMessages(chatId, owner, exported([last + 60_000, "Nora", "where's the flour"], [first - 86_400_000, "Eli", "is this the right number"]));
    await writeReport(await orderReport(owner, chatId, { ...order, about: "since" }, "a"));
    const sent = stub.requests.filter((r) => r.stream).at(-1)!;
    expect(JSON.stringify(sent)).toContain("1 message has come in since, from #195 on");
  });

  it("carries along where messages are missing", async () => {
    const holes: [number, number][] = [[first, chat.messages[1].at]];
    const owner = await newOwner();
    const id = await saveChat(owner, unpack(JSON.parse(JSON.stringify(pack({ ...chat, holes })))));
    expect((await openChat(id, owner)).holes).toEqual(holes);
    expect(() => unpack({ ...pack(chat), holes: [[2, 1]] })).toThrow();
  });
});

describe("signing in", () => {
  it("puts an email on what this browser already has", async () => {
    const { owner } = await start();
    const email = readEmail(" Nora@Example.com ");
    expect(email).toBe("nora@example.com");
    expect(await redeemCode(email, await newCode(email), owner)).toBe(owner);
    expect(await emailOf(owner)).toBe(email);
  });
  it("brings chats from a second device together", async () => {
    const first = await start();
    const second = await start();
    await redeemCode("two@example.com", await newCode("two@example.com"), first.owner);
    expect(await redeemCode("two@example.com", await newCode("two@example.com"), second.owner)).toBe(first.owner);
    expect(await listChats(first.owner)).toHaveLength(2);
  });
  it("takes a code once, and stops guessing after five tries", async () => {
    const real = await newCode("guess@example.com");
    const wrong = real === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) expect(await code(redeemCode("guess@example.com", wrong, null))).toBe("wrong-code");
    expect(await code(redeemCode("guess@example.com", real, null))).toBe("old-code");
    const next = await newCode("guess@example.com");
    expect(await code(redeemCode("guess@example.com", next, null))).toBe("fine");
    expect(await code(redeemCode("guess@example.com", next, null))).toBe("old-code");
  });
  it("stores tokens and codes only as digests", async () => {
    const token = await newSession(await newOwner());
    expect(await one("SELECT 1 AS x FROM sessions WHERE token = ?", token)).toBeUndefined();
    expect(await one("SELECT 1 AS x FROM sessions WHERE token = ?", digest(token))).toBeTruthy();
  });
  it("rejects what isn't an address", () => {
    expect(() => readEmail("nora")).toThrow();
  });
});

it("writes about a group as well", async () => {
  stub.report = quiz.report;
  const owner = await newOwner();
  const id = await orderReport(owner, await saveChat(owner, sampleChat(quiz)), order, "a");
  await writeReport(id);
  const { doc } = (await viewReport(id, owner)).view;
  expect(doc!.people.filter((p) => p.bird).map((p) => p.name).sort()).toEqual(["Big Gareth", "Dev", "Ines", "Marcie", "Tobes"]);
});
