import { countedReport } from "../engine/count";
import { asText, assemble, type ReportDoc, type Source } from "../engine/markup";
import { findMoments, type Moment } from "../engine/moments";
import { mutterPrompt, reportPrompt } from "../engine/prompts";
import { transcribe } from "../engine/select";
import { facts, measure } from "../engine/stats";
import type { Chat } from "../engine/types";
import { Problem, type Mutter } from "../shared";
import { openChat } from "./chats";
import { remark, write, WritingProblem } from "./claude";
import { all, one, run } from "./db";
import { tellOwner } from "./mail";
import { MOST_TRIES, openRequest, STALE, type Request } from "./reports";
import { seal, unseal } from "./seal";
import { settings } from "./settings";

const SAVE_EVERY = 1200;
const BEAT_EVERY = 15_000;

/**
 * Writes one report, start to finish. It runs after the response has gone out, saves as it goes,
 * and can be called again if the server died halfway: only one copy gets past the first line.
 */
export async function writeReport(id: string): Promise<void> {
  const now = Date.now();
  const mine = await run(
    `UPDATE reports SET status = 'writing', beat = ?, tries = tries + 1
     WHERE id = ? AND tries < ? AND (status = 'waiting' OR (status = 'writing' AND beat < ?))`,
    now,
    id,
    MOST_TRIES,
    now - STALE,
  );
  if (!mine) return;

  const pulse = setInterval(() => void beat(id), BEAT_EVERY);
  try {
    const row = (await one("SELECT * FROM reports WHERE id = ?", id))!;
    const request = openRequest(row);
    const chat = await openChat(String(row.chat));
    const stats = measure(chat);
    const source: Source = { chat, stats, facts: facts(chat, stats) };

    let doc: ReportDoc;
    if (Number(row.counted)) {
      doc = assemble(countedReport(chat, stats), source);
    } else {
      const moments = findMoments(chat, stats);
      const muttering = mutter(id, chat, moments, request);
      doc = await compose(id, String(row.chat), source, request);
      await muttering;
    }
    await run("UPDATE reports SET status = 'done', doc = ?, beat = ? WHERE id = ?", seal(`report:${id}:doc`, doc), Date.now(), id);
    await tellOwner(String(row.owner), id, doc.title, request.writer);
  } catch (e) {
    const code = e instanceof WritingProblem ? e.code : "broken";
    if (!(e instanceof WritingProblem) && !(e instanceof Problem)) console.error(`Report ${id} failed:`, e);
    await run("UPDATE reports SET status = 'failed', problem = ?, beat = ? WHERE id = ?", code, Date.now(), id);
  } finally {
    clearInterval(pulse);
  }
}

const beat = (id: string) =>
  run("UPDATE reports SET beat = ? WHERE id = ? AND status = 'writing'", Date.now(), id).catch(() => {});

async function compose(id: string, chatId: string, source: Source, request: Request): Promise<ReportDoc> {
  const transcript = transcribe(source.chat, settings().transcriptTokens);
  const prompt = reportPrompt(source.chat, source.facts, transcript, request, await earlierReports(chatId, id));

  let latest = "";
  let saved = "";
  let saving = false;
  const save = async () => {
    if (saving || latest === saved) return;
    saving = true;
    saved = latest;
    const partial = assemble(latest, source, false);
    await run("UPDATE reports SET doc = ?, beat = ? WHERE id = ? AND status = 'writing'", seal(`report:${id}:doc`, partial), Date.now(), id).catch(() => {});
    saving = false;
  };
  const timer = setInterval(() => void save(), SAVE_EVERY);
  try {
    const raw = await write(prompt, (soFar) => {
      latest = soFar;
    });
    const doc = assemble(raw, source);
    if (doc.blocks.length < 3) throw new WritingProblem("cut");
    doc.title ||= source.chat.title;
    return doc;
  } finally {
    clearInterval(timer);
  }
}

/** So a second report doesn't repeat the first. */
async function earlierReports(chatId: string, except: string) {
  const rows = await all(
    "SELECT * FROM reports WHERE chat = ? AND id != ? AND status = 'done' AND counted = 0 ORDER BY created DESC LIMIT 6",
    chatId,
    except,
  );
  return rows
    .slice(0, 3)
    .reverse()
    .map((row) => {
      const doc = unseal<ReportDoc>(`report:${row.id}:doc`, row.doc);
      return { title: doc.title, question: openRequest(row).question ?? "", text: asText(doc, "").slice(0, 14_000) };
    });
}

async function mutter(id: string, chat: Chat, moments: Moment[], request: Request): Promise<void> {
  if (!moments.length) return;
  const save = (notes: string[]) => {
    const mutters: Mutter[] = moments.map((m, i) => ({
      messages: chat.messages.slice(m.from, m.to + 1).map(({ who, at, text, kind }) => ({ who, at, text: text.slice(0, 400), kind })),
      note: notes[i],
    }));
    return run("UPDATE reports SET mutters = ? WHERE id = ?", seal(`report:${id}:mutters`, mutters.filter((m) => m.note)), id);
  };
  const written = await remark(mutterPrompt(chat, moments, request), moments.length);
  // The built-in remarks are in English and in Frank's voice, so they only stand in for him.
  if (written) await save(written);
  else if (request.writer === "frank" && /^english$/i.test(request.language)) await save(moments.map((m) => m.note));
}
