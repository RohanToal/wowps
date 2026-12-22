import { countedReport } from "../engine/count";
import { assemble, type ReportDoc } from "../engine/markup";
import { gather, type Material } from "../engine/material";
import { momentsIn } from "../engine/moments";
import { mutterPrompt, reportPrompt, type Past } from "../engine/prompts";
import { transcribeAll } from "../engine/select";
import { pastOf } from "../orders";
import { Problem, type Mutter } from "../shared";
import { openChat } from "./chats";
import { remark, write, WritingProblem } from "./claude";
import { one, run } from "./db";
import { tellOwner } from "./mail";
import { chatsRead, earlierReports, MOST_TRIES, openRequest, STALE, type Request } from "./reports";
import { seal } from "./seal";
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
    const counted = Boolean(Number(row.counted));
    const chats = await chatsRead(id);
    const material = gather(await Promise.all(chats.map((c) => openChat(c))));
    const past = pastOf(await earlierReports(chats, id), !counted);

    let doc: ReportDoc;
    if (counted) {
      doc = assemble(countedReport(material, request, past.read), material);
    } else {
      const muttering = mutter(id, material, request);
      doc = await compose(id, material, request, past);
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

async function compose(id: string, material: Material, request: Request, past: Past): Promise<ReportDoc> {
  const transcripts = transcribeAll(material.parts, settings().transcriptTokens);
  const prompt = reportPrompt(material, transcripts, request, past);

  let latest = "";
  let saved = "";
  let saving = false;
  const save = async () => {
    if (saving || latest === saved) return;
    saving = true;
    saved = latest;
    const partial = assemble(latest, material, false);
    await run("UPDATE reports SET doc = ?, beat = ? WHERE id = ? AND status = 'writing'", seal(`report:${id}:doc`, partial), Date.now(), id).catch(() => {});
    saving = false;
  };
  const timer = setInterval(() => void save(), SAVE_EVERY);
  try {
    const raw = await write(prompt, (soFar) => {
      latest = soFar;
    });
    const doc = assemble(raw, material);
    if (doc.blocks.length < 3) throw new WritingProblem("cut");
    doc.title ||= material.chat.title;
    return doc;
  } finally {
    clearInterval(timer);
  }
}

async function mutter(id: string, material: Material, request: Request): Promise<void> {
  const { chat } = material;
  const moments = momentsIn(material);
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
