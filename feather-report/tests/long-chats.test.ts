import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Chat } from "@/engine/types";
import { SAMPLES } from "@/engine/samples";
import { deleteChat, saveChat, tidy } from "@/server/chats";
import { closeDb, one, run } from "@/server/db";
import { writeReport } from "@/server/desk";
import { deleteReport, orderAgain, orderReport, retryReport, viewReport } from "@/server/reports";
import { newOwner } from "@/server/visitors";
import { longChat } from "./helpers";
import { isReading, numbersIn, stubClaude, type Stub } from "./stub-claude";

/** Chats that don't fit in one request, on the server. */

const order = { writer: "frank", language: "English" };
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

let dir: string;
let stub: Stub;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "feather-"));
  stub = await stubClaude(SAMPLES[0].report);
  for (const name of Object.keys(process.env)) if (name.startsWith("ANTHROPIC_")) vi.stubEnv(name, undefined);
  vi.stubEnv("DATABASE_URL", `file:${join(dir, "test.db")}`);
  vi.stubEnv("ANTHROPIC_CONFIG_DIR", dir);
  vi.stubEnv("ANTHROPIC_BASE_URL", stub.url);
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterAll(async () => {
  await closeDb();
  await stub.close();
  rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => {
  Object.assign(stub, { mood: "well", requests: [], declines: null, room: Infinity, stamina: Infinity, hiccups: 0, pace: 0, busy: { now: 0, most: 0 } });
  // The least it can be set to, so a chat of 9,000 messages is already a long one.
  vi.stubEnv("MAX_TRANSCRIPT_TOKENS", "60000");
});
afterEach(() => void vi.stubEnv("LIMIT_PER_DAY", undefined));

/** What was sent to have notes taken, and what was sent to have the report written. */
const sent = () => {
  const all = stub.requests.filter((r) => r.stream).map((r) => ({ ...r, text: (r.messages as { content: string }[])[0].content }));
  return { readings: all.filter((r) => isReading(r.text)), reports: all.filter((r) => !isReading(r.text)) };
};
const read = () => sent().readings.flatMap((r) => numbersIn(r.text)).sort((a, b) => a - b);

async function ordered(...chats: Chat[]) {
  const owner = await newOwner();
  const [first, ...others] = await Promise.all(chats.map((c) => saveChat(owner, c)));
  const id = await orderReport(owner, first, { ...order, ...(others.length && { about: "across", with: others }) }, "a");
  return { owner, id, chat: first, view: async () => (await viewReport(id, owner)).view };
}

describe("a chat too long for one request", () => {
  it("is read whole, whatever its length, and leaves no notes behind", async () => {
    vi.stubEnv("MAX_TRANSCRIPT_TOKENS", undefined);
    const chat = longChat(40_000);
    const { id, view } = await ordered(chat);
    await writeReport(id);
    expect(read()).toEqual(upTo(40_000));
    const { readings, reports } = sent();
    expect(readings.length).toBeGreaterThan(8);
    expect(readings[0]).toMatchObject({ model: "claude-opus-5-6", fallbacks: "default", output_config: { effort: "medium" } });
    expect(reports).toHaveLength(1);
    for (const [i, r] of readings.entries()) {
      expect(reports[0].text).toContain(`<notes part="${i + 1}"`);
      expect(reports[0].text).toContain(`From #${numbersIn(r.text)[0]} to #`);
    }
    expect(await view()).toMatchObject({ status: "done", messageCount: 40_000, progress: null, doc: { read: { parts: readings.length, missed: [] } } });
    expect((await one("SELECT reading FROM reports WHERE id = ?", id))!.reading).toBeNull();
  }, 60_000);

  it("goes in one request when it fits", async () => {
    vi.stubEnv("MAX_TRANSCRIPT_TOKENS", undefined);
    const { id, view } = await ordered(longChat(9000));
    await writeReport(id);
    const { readings, reports } = sent();
    expect(readings).toHaveLength(0);
    expect(numbersIn(reports[0].text)).toEqual(upTo(9000));
    expect((await view()).doc!.read).toEqual({ parts: 1, missed: [] });
  });

  it("is read whole along with other chats", async () => {
    const { id } = await ordered(longChat(5000, 1), longChat(40, 2), longChat(4000, 3));
    await writeReport(id);
    expect(read()).toEqual(upTo(9040));
  });

  it("can be read by another model than the one that writes", async () => {
    vi.stubEnv("READING_MODEL", "claude-haiku-5-5");
    const { id } = await ordered(longChat(9000));
    await writeReport(id);
    const { readings, reports } = sent();
    expect(new Set(readings.map((r) => (r as { model?: string }).model))).toEqual(new Set(["claude-haiku-5-5"]));
    // Haiku has no stand-in for when it declines, and refuses to be asked for one by name.
    expect(readings[0]).not.toHaveProperty("fallbacks");
    expect(reports[0]).toMatchObject({ model: "claude-opus-5-6", fallbacks: "default" });
    vi.stubEnv("READING_MODEL", undefined);
  });

  it("shows how far the reading has got", async () => {
    const chat = longChat(24_000);
    const { id, view } = await ordered(chat);
    stub.pace = 3;
    const seen: number[] = [];
    const writing = writeReport(id);
    await vi.waitFor(async () => {
      const { progress, status } = await view();
      if (progress && progress.read !== seen.at(-1)) seen.push(progress.read);
      expect(status).toBe("writing");
      expect(progress!.read).toBe(24_000);
      expect(progress!.until).toBe(chat.messages[23_999].at);
    }, { timeout: 20_000, interval: 15 });
    expect(seen[0]).toBe(0);
    expect(seen.length).toBeGreaterThan(3);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(stub.busy.most).toBe(4);
    // Nobody else gets to see that much.
    await run("UPDATE reports SET shared = 1 WHERE id = ?", id);
    expect((await viewReport(id, null)).view.progress).toBeNull();
    stub.pace = 0;
    await writing;
    expect((await view()).progress).toBeNull();
  }, 40_000);

  it("goes on where it stopped when Claude was too busy, and keeps its notes unreadable on disk", async () => {
    const { id, owner, view } = await ordered(longChat(24_000));
    stub.stamina = 5;
    await writeReport(id);
    const failed = await view();
    expect(failed).toMatchObject({ status: "failed", problem: expect.stringContaining("buried") });
    expect(failed.progress!.read).toBeGreaterThan(5000);
    expect(failed.progress!.read).toBeLessThan(24_000);
    const already = sent().readings.length;
    await closeDb();
    expect(readFileSync(join(dir, "test.db")).toString("latin1")).not.toContain("the dentist, the kids");

    stub.stamina = Infinity;
    stub.requests = [];
    await retryReport(id, owner);
    await writeReport(id);
    expect(await view()).toMatchObject({ status: "done", doc: { read: { missed: [] } } });
    const { readings, reports } = sent();
    expect(readings.length).toBeLessThan(already);
    expect(readings.flatMap((r) => numbersIn(r.text))).toHaveLength(24_000 - failed.progress!.read);
    // The writer gets the notes from before as well.
    expect(reports[0].text.match(/<notes part=/g)).toHaveLength((await view()).doc!.read!.parts);
  }, 30_000);

  it("isn't given up while it gets somewhere, however often the server restarts", async () => {
    const { id, owner, view } = await ordered(longChat(24_000));
    // Cut off for the third time. One more would be the last.
    await run("UPDATE reports SET status = 'writing', tries = 3, beat = ? WHERE id = ?", Date.now() - 5 * 60_000, id);
    expect((await viewReport(id, owner)).needsHelp).toBe(true);
    await writeReport(id);
    expect((await view()).status).toBe("done");
    expect(Number((await one("SELECT tries FROM reports WHERE id = ?", id))!.tries)).toBe(1);
  }, 20_000);

  it("reads the rest when one part is declined, and says which part that was", async () => {
    const chat = longChat(24_000);
    const { id, owner, view } = await ordered(chat);
    stub.declines = (request) => isReading(request) && /^#12000 /m.test(request);
    await writeReport(id);
    const { doc, status } = await view();
    expect(status).toBe("done");
    const [missed, ...more] = doc!.read!.missed;
    expect(more).toEqual([]);
    expect(missed.count).toBeGreaterThan(500);
    expect(missed.from).toBeLessThan(chat.messages[11_999].at);
    expect(missed.to).toBeGreaterThan(chat.messages[11_999].at);
    expect(sent().reports[0].text).toContain("What you could not read is #");

    // Ordered again, it is a new report, and the old one stays.
    stub.declines = null;
    const again = await orderAgain(owner, id, "a");
    await writeReport(again);
    expect((await viewReport(again, owner)).view).toMatchObject({ status: "done", doc: { read: { missed: [] } } });
    expect((await view()).status).toBe("done");
  }, 30_000);

  it("is declined as a whole only if every part is", async () => {
    const { id, view } = await ordered(longChat(9000));
    stub.mood = "refuses";
    await writeReport(id);
    expect(await view()).toMatchObject({ status: "failed", problem: expect.stringContaining("wouldn't write about it") });
  });

  it("is read in parts after all when the model can't take it in one go", async () => {
    vi.stubEnv("MAX_TRANSCRIPT_TOKENS", undefined);
    const { id, view } = await ordered(longChat(12_000));
    stub.room = 400_000;
    await writeReport(id);
    expect(await view()).toMatchObject({ status: "done", doc: { read: { missed: [] } } });
    expect(read()).toEqual(upTo(12_000));
  }, 20_000);

  it("isn't thrown off by an answer that breaks off halfway", async () => {
    const { id, view } = await ordered(longChat(9000));
    stub.hiccups = 1;
    await writeReport(id);
    expect((await view()).status).toBe("done");
    // One part was asked for twice.
    expect(sent().readings).toHaveLength((await view()).doc!.read!.parts + 1);
  }, 20_000);

  it("isn't read any further once its report has been deleted", async () => {
    const { id, owner } = await ordered(longChat(40_000));
    stub.pace = 2;
    const writing = writeReport(id);
    await vi.waitFor(() => expect(sent().readings.length).toBe(4));
    await deleteReport(id, owner);
    await writing;
    expect(sent()).toMatchObject({ reports: [] });
    expect(sent().readings).toHaveLength(4);
  }, 20_000);

  it("takes its notes along when the messages are deleted", async () => {
    const { id, owner, chat } = await ordered(longChat(24_000));
    const notes = async () => (await one("SELECT reading FROM reports WHERE id = ?", id))?.reading ?? null;
    stub.stamina = 5;
    await writeReport(id);
    expect(await notes()).not.toBeNull();
    await tidy(Date.now() + 6 * 86_400_000);
    expect(await notes()).not.toBeNull();
    await tidy(Date.now() + 8 * 86_400_000);
    expect(await notes()).toBeNull();
    await deleteChat(chat, owner);
    expect(await one("SELECT 1 AS x FROM reports WHERE id = ?", id)).toBeUndefined();
  }, 20_000);

  it("counts for as much of the day's reports as it costs", async () => {
    const used = async () => Number((await one("SELECT SUM(count) AS n FROM uses WHERE key = 'everyone'"))?.n ?? 0);
    const before = await used();
    await ordered(longChat(9000));
    expect(await used()).toBe(before + 1);
    await ordered(longChat(40_000));
    expect(await used()).toBe(before + 3);
  });
});

describe("a database from before long chats were read in parts", () => {
  it("is brought up to date, with everything still in it", async () => {
    await closeDb();
    const url = `file:${join(dir, "old.db")}`;
    const old = createClient({ url });
    await old.execute(`CREATE TABLE reports (id TEXT PRIMARY KEY, chat TEXT NOT NULL, owner TEXT NOT NULL, created INTEGER NOT NULL, status TEXT NOT NULL, beat INTEGER NOT NULL,
      tries INTEGER NOT NULL DEFAULT 0, problem TEXT, counted INTEGER NOT NULL DEFAULT 0, shared INTEGER NOT NULL DEFAULT 0, request BLOB NOT NULL, doc BLOB, mutters BLOB)`);
    await old.execute("INSERT INTO reports (id, chat, owner, created, status, beat, request) VALUES ('kept', 'c', 'o', 1, 'done', 1, x'00')");
    old.close();
    vi.stubEnv("DATABASE_URL", url);
    try {
      expect(await one("SELECT id, reading FROM reports")).toMatchObject({ id: "kept", reading: null });
      const { id, view } = await ordered(longChat(9000));
      await writeReport(id);
      expect((await view()).status).toBe("done");
      await closeDb();
      expect(await one("SELECT COUNT(*) AS n FROM reports")).toMatchObject({ n: 2 });
    } finally {
      await closeDb();
      vi.stubEnv("DATABASE_URL", `file:${join(dir, "test.db")}`);
    }
  });
});
