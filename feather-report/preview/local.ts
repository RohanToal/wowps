import { countedReport } from "../src/engine/count";
import { feelsUnsafe, MOST_CHATS } from "../src/engine/followups";
import { assemble, type ReportDoc } from "../src/engine/markup";
import { gather, type Material } from "../src/engine/material";
import { momentsIn } from "../src/engine/moments";
import { firstNew, mutterPrompt, type Notes, type Order, type Past, type Prompt } from "../src/engine/prompts";
import { readAll, type Progress } from "../src/engine/reading";
import { DAY, HOUR, measure } from "../src/engine/stats";
import { bytesIn } from "../src/engine/transcript";
import type { Chat, ChatKind, Source } from "../src/engine/types";
import { WRITERS } from "../src/engine/writers";
import { muttersFor, openQuestions, pastOf, PROBLEMS, readOrder, requestFrom, summaryOf, withMore, type Earlier, type PlacedOrder } from "../src/orders";
import { Problem, type ChatDetail, type ChatSummary, type Features, type Mutter, type ReportStatus, type ReportView } from "../src/shared";
import type { Backend } from "../src/ui/backend";
import { findClaude, inFull, inTurn, isClosed, roomIn, type Sample } from "./claude";
import { openShelf } from "./shelf";

/** The whole app without a server. Chats and reports stay in this browser, and Claude is asked through the page. */

export const LOCAL: Omit<Features, "ai"> = {
  mail: false,
  keepDays: 7,
  keepHoursUnused: 48,
  local: true,
  // The page may send 256 KiB at a time, and an everyday message takes about 53 bytes.
  long: { from: 4000, part: 4500 },
};

const SAVE_EVERY = 1200;
const MOST_AT_ONCE = 2;

/** What stays of a chat when its messages are gone. They're kept apart, because they can be big. */
interface KeptChat {
  id: string;
  title: string;
  kind: ChatKind;
  source: Source;
  total: number;
  created: number;
  expires: number;
}

interface KeptReport {
  id: string;
  chats: string[];
  created: number;
  status: ReportStatus;
  counted: boolean;
  request: PlacedOrder;
  doc: ReportDoc | null;
  mutters: Mutter[];
  /** While a long chat is read in parts. The notes are kept apart, under "notes/". */
  progress?: Progress | null;
  problem: string | null;
}

const shelf = openShelf();
const writing = new Map<string, AbortController>();

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => "abcdefghijkmnpqrstuvwxyz23456789"[n % 32]).join("");

const NO_CHAT = () => new Problem("no-chat", "That chat isn't here. It may have been deleted.", 404);
const NO_REPORT = () => new Problem("no-report", "There's no report here.", 404);
const EXPIRED = () => new Problem("expired", "The messages in this chat have been deleted, as promised. Add it again to ask for more.", 410);

const about = (chat: Chat) => ({ title: chat.title, kind: chat.kind, source: chat.source, total: chat.messages.length });

async function find(id: string): Promise<KeptChat> {
  const kept = await shelf.get<KeptChat>(`chat/${id}`);
  if (!kept) throw NO_CHAT();
  return kept;
}

/** Null once its time is up, even if nobody has got round to deleting it. */
const messagesOf = async (kept: KeptChat) => (kept.expires > Date.now() ? ((await shelf.get<Chat>(`messages/${kept.id}`)) ?? null) : null);

async function open(id: string): Promise<Chat> {
  const chat = await messagesOf(await find(id));
  if (!chat) throw EXPIRED();
  return chat;
}

async function findReport(id: string): Promise<KeptReport> {
  const report = await shelf.get<KeptReport>(`report/${id}`);
  if (!report) throw NO_REPORT();
  return report;
}

const allReports = async () => (await shelf.list<KeptReport>("report/")).sort((a, b) => a.created - b.created);
const summary = (r: KeptReport) => summaryOf({ ...r, shared: false }, r.request, r.doc);

/** Reports about these chats and no others, oldest first. */
async function earlier(chats: string[], except = ""): Promise<Earlier[]> {
  const reports = (await allReports()).filter((r) => r.id !== except && r.chats.every((c) => chats.includes(c)));
  return reports.map(({ request: { asked, total, until, ...order }, counted, status, doc }) => ({ order, asked, total, until, counted, doc: status === "done" ? doc : null }));
}

/** Deletes what has run out. */
async function tidy(): Promise<void> {
  const reports = await allReports();
  for (const chat of await shelf.list<KeptChat>("chat/")) {
    if (chat.expires > Date.now()) continue;
    const used = reports.filter((r) => r.chats.includes(chat.id));
    await shelf.remove(`messages/${chat.id}`, ...used.map((r) => `notes/${r.id}`), ...(used.length ? [] : [`chat/${chat.id}`]));
  }
}

const lockFor = (id: string) => `feather-report ${id}`;

/** Runs while the browser knows it's running, so another copy of the page can tell a report in progress from one that was cut off. */
async function holding(id: string, work: () => Promise<void>): Promise<void> {
  let started = false;
  const once = () => {
    started = true;
    return work();
  };
  try {
    if (globalThis.navigator?.locks) return await navigator.locks.request(lockFor(id), once);
  } catch (e) {
    if (started) throw e;
  }
  return once();
}

async function beingWritten(id: string): Promise<boolean> {
  if (writing.has(id)) return true;
  try {
    const { held = [] } = await navigator.locks.query();
    return held.some((lock) => lock.name === lockFor(id));
  } catch {
    return false;
  }
}

const cutOff = () => Object.assign(new Error("Cut off"), { code: "cut" });

/** Says why in words. */
function explain(e: unknown, name: string): string {
  const { code, reason } = (typeof e === "object" && e ? e : {}) as { code?: string; reason?: string };
  if (isClosed(code)) {
    return code === "not_granted"
      ? `Claude wasn't allowed to answer here, so ${name} couldn't read the chat. Reload the page to be asked again, or press "Try again" for a report made by counting.`
      : `Claude can't be asked from here, so ${name} couldn't read the chat. Press "Try again" for a report made by counting.`;
  }
  if (code === "rate_limited") return reason === "usage_limit" ? "You've reached the limit of your Claude plan. Try again when it resets." : PROBLEMS.busy(name);
  if (code === "session_expired") return "You've been signed out of Claude. Sign in again, then reload this page.";
  if (code === "refused") return PROBLEMS.refused(name);
  if (code === "empty_completion" || code === "cut") return PROBLEMS.cut(name);
  console.warn("Writing failed:", code ?? e);
  return PROBLEMS.broken(name);
}

export function local(ai: boolean, onClosed: () => void): Backend {
  async function write(id: string): Promise<void> {
    const stop = new AbortController();
    writing.set(id, stop);
    const report = await findReport(id);
    const { request } = report;
    // Nothing is saved for a report that has been deleted in the meantime.
    const save = async (changes: Partial<KeptReport>) => {
      Object.assign(report, changes);
      if (!stop.signal.aborted) await shelf.put(`report/${id}`, report);
    };
    try {
      await holding(id, async () => {
        try {
          await save({ status: "writing" });
          const material = gather(await Promise.all(report.chats.map(open)));
          const past = pastOf(await earlier(report.chats, id), !report.counted);
          const claude = report.counted ? null : await findClaude();
          const doc = claude
            ? await compose(claude, id, material, request, past, stop.signal, save)
            : assemble(countedReport(material, request, past.read && firstNew(material.chat, past.read)), material);
          await save({ status: "done", counted: !claude, doc, progress: null });
          await shelf.remove(`notes/${id}`);
        } catch (e) {
          if (stop.signal.aborted) return;
          await save({ status: "failed", problem: explain(e, WRITERS[request.writer].name) });
          if (isClosed(undefined)) onClosed();
        }
      });
    } finally {
      writing.delete(id);
      // Remarks that are still on their way have nothing left to be read in front of.
      stop.abort();
    }
  }

  const begin = (id: string) => void write(id).catch((e) => console.warn("Writing stopped:", e));

  const view = async (r: KeptReport): Promise<ReportView> => {
    const chats = await Promise.all(r.chats.map((id) => shelf.get<KeptChat>(`chat/${id}`)));
    return {
      ...summary(r),
      mine: true,
      kind: r.request.kind,
      counted: r.counted,
      doc: r.doc,
      mutters: r.status === "done" ? [] : r.mutters,
      progress: r.progress ?? null,
      people: r.request.people,
      me: r.request.me,
      messageCount: r.request.total,
      chats: r.request.chats ?? [],
      problem: r.problem,
      chatIds: r.chats,
      chatGone: chats.some((c) => !c || c.expires < Date.now()),
      unsafe: feelsUnsafe(r.request.answers),
    };
  };

  const listed = async (kept: KeptChat, reports: KeptReport[]): Promise<ChatSummary> => ({
    ...kept,
    expires: kept.expires > Date.now() ? kept.expires : null,
    reports: reports.filter((r) => r.chats.includes(kept.id)).map(summary),
  });

  const removeReports = async (reports: KeptReport[]) => {
    for (const { id } of reports) writing.get(id)?.abort();
    await shelf.remove(...reports.flatMap((r) => [`report/${r.id}`, `notes/${r.id}`]));
  };

  const place = async (chats: string[], opened: Chat[], order: Order & { asked: string }): Promise<string> => {
    const id = newId();
    const report: KeptReport = {
      id,
      chats,
      created: Date.now(),
      status: "waiting",
      counted: !ai,
      request: requestFrom(order, opened),
      doc: null,
      mutters: [],
      problem: null,
    };
    await shelf.put(`report/${id}`, report);
    for (const c of chats) await shelf.put(`chat/${c}`, { ...(await find(c)), expires: Date.now() + LOCAL.keepDays * DAY });
    begin(id);
    return id;
  };

  const notTooMany = () => {
    if (ai && writing.size >= MOST_AT_ONCE) throw new Problem("busy", "Two reports are already being written. Let one of them finish.");
  };

  const noMail = async () => {
    throw new Problem("no-mail", "This preview doesn't send email.");
  };

  return {
    me: async () => {
      await tidy();
      return { email: null, features: { ...LOCAL, ai } };
    },

    saveChat: async (chat) => {
      const id = newId();
      const now = Date.now();
      await shelf.put(`messages/${id}`, chat);
      await shelf.put(`chat/${id}`, { id, ...about(chat), created: now, expires: now + LOCAL.keepHoursUnused * HOUR } satisfies KeptChat);
      return id;
    },

    listChats: async () => {
      const reports = await allReports();
      const chats = (await shelf.list<KeptChat>("chat/")).sort((a, b) => b.created - a.created);
      return Promise.all(chats.map((c) => listed(c, reports)));
    },

    getChat: async (id): Promise<ChatDetail> => {
      const kept = await find(id);
      const [chat, before, reports] = await Promise.all([messagesOf(kept), earlier([id]), allReports()]);
      const past = pastOf(before, ai);
      return {
        ...(await listed(kept, reports)),
        ideas: openQuestions(before),
        reported: past.read !== null,
        told: past.told,
        people: chat?.people ?? [],
        me: chat?.me ?? 0,
        from: chat?.messages[0].at ?? 0,
        to: chat?.messages[chat.messages.length - 1].at ?? 0,
        holes: chat?.holes ?? [],
        cut: chat?.cut ?? null,
      };
    },

    getNumbers: async (id) => {
      const chat = await open(id);
      return { title: chat.title, kind: chat.kind, people: chat.people, me: chat.me, stats: measure(chat) };
    },

    addMessages: async (id, more) => {
      const { chat, added } = withMore(await open(id), more);
      await shelf.put(`messages/${id}`, chat);
      await shelf.put(`chat/${id}`, { ...(await find(id)), ...about(chat) });
      return added;
    },

    deleteChat: async (id) => {
      await removeReports((await allReports()).filter((r) => r.chats.includes(id)));
      await shelf.remove(`messages/${id}`, `chat/${id}`);
    },

    order: async (first, { with: others = [], ...input }) => {
      notTooMany();
      const chats = [...new Set([first, ...(input.about === "across" ? others : [])])];
      if (chats.length > MOST_CHATS) throw new Problem("many-chats", "Five chats is the most that can be read together.");
      const opened = await Promise.all(chats.map(open));
      return place(chats, opened, readOrder({ ...input }, opened, pastOf(await earlier(chats), ai).read !== null));
    },

    again: async (id) => {
      notTooMany();
      const { chats, request } = await findReport(id);
      const { writer, language, about, answers, context, asked } = request;
      return place(chats, await Promise.all(chats.map(open)), { writer, language, about, answers, context, asked });
    },

    getReport: async (id) => {
      const report = await findReport(id);
      const unfinished = report.status === "waiting" || report.status === "writing";
      if (unfinished && !(await beingWritten(id))) {
        // It may have finished between those two looks.
        const now = await findReport(id);
        if (now.status !== report.status) return view(now);
        Object.assign(report, { status: "failed", problem: "The page was closed or reloaded before this was finished. Try again." });
        await shelf.put(`report/${id}`, report);
      }
      return view(report);
    },

    retry: async (id) => {
      const report = await findReport(id);
      if (report.status !== "failed") return;
      await Promise.all(report.chats.map(open));
      await shelf.put(`report/${id}`, { ...report, status: "waiting", counted: !ai, doc: null, mutters: [], problem: null } satisfies KeptReport);
      begin(id);
    },

    deleteReport: async (id) => removeReports([await findReport(id)]),
    share: async () => {
      throw new Problem("no-links", "This preview can't make links. Copy the report as text instead.");
    },
    linkTo: null,

    deleteEverything: async () => {
      for (const stop of writing.values()) stop.abort();
      await shelf.clear();
    },
    logout: async () => {},
    sendCode: noMail,
    checkCode: noMail,
  };
}

/** Reads every message with Claude and then writes, saving what's there so far. Resolves to the finished report. */
async function compose(
  claude: Sample,
  id: string,
  material: Material,
  request: PlacedOrder,
  past: Past,
  signal: AbortSignal,
  save: (changes: Partial<KeptReport>) => Promise<void>,
): Promise<ReportDoc> {
  void mutter(claude, material, request, signal).then((mutters) => save({ mutters }));

  const asText = ({ system, user }: Prompt) => `${system}\n\n${user}`;
  const room = await roomIn(claude);
  // The rest is kept free for the report itself. If it's cut off, what there is of it is sent along to be finished.
  const desk = Math.floor(room * 0.91);
  const { prompt, read } = await readAll(
    material,
    request,
    past,
    {
      size: bytesIn,
      whole: desk,
      part: room,
      desk,
      word: 6.5,
      atOnce: 2,
      read: async (part) => {
        const { text } = await inTurn(() => claude(asText(part), { modelTier: "default", cache: false, signal }));
        if (!text.trim()) throw cutOff();
        return text;
      },
      declined: (e) => (e as { code?: string } | null)?.code === "refused",
      keep: async (notes, progress) => {
        if (!signal.aborted) await shelf.put(`notes/${id}`, notes);
        await save({ progress });
      },
    },
    await shelf.get<Notes[]>(`notes/${id}`),
  );

  let latest = "";
  let saved = "";
  const timer = setInterval(() => {
    if (latest === saved) return;
    saved = latest;
    void save({ doc: assemble(latest, material, false) });
  }, SAVE_EVERY);
  try {
    const text = await inFull(claude, asText(prompt), signal, (soFar) => {
      latest = soFar;
    });
    if (text === null) throw cutOff();
    const doc = assemble(text, material);
    if (doc.blocks.length < 3) throw cutOff();
    doc.title ||= material.chat.title;
    doc.read = read;
    return doc;
  } finally {
    clearInterval(timer);
  }
}

/** Remarks to read while waiting. Without them there is still a report. */
async function mutter(claude: Sample, material: Material, request: PlacedOrder, signal: AbortSignal): Promise<Mutter[]> {
  const moments = momentsIn(material);
  if (!moments.length) return [];
  const { system, user } = mutterPrompt(material.chat, moments, request);
  const shape = `Answer with nothing but a JSON object like {"notes": ["first note", "second note"]}, with exactly ${moments.length} notes.`;
  const notes = await claude.json(`${system}\n\n${user}\n\n${shape}`, { signal, cache: false }).then(
    (value) => (value as { notes?: unknown } | null)?.notes,
    () => null,
  );
  const good = Array.isArray(notes) && notes.length === moments.length && notes.every((n) => typeof n === "string");
  return muttersFor(material, moments, good ? notes.map((n: string) => n.trim().slice(0, 200)) : null, request);
}
