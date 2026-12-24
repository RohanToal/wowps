import { countedReport } from "../engine/count";
import { assemble, type ReportDoc } from "../engine/markup";
import { gather, type Material } from "../engine/material";
import { momentsIn } from "../engine/moments";
import { firstNew, mutterPrompt, type Notes, type Past, type Prompt } from "../engine/prompts";
import { readAll, type Reader } from "../engine/reading";
import { tokensIn } from "../engine/transcript";
import { muttersFor, pastOf, type PlacedOrder } from "../orders";
import { Problem } from "../shared";
import { openChat } from "./chats";
import { remark, takeNotes, write, WritingProblem } from "./claude";
import { one, run } from "./db";
import { tellOwner } from "./mail";
import { chatsRead, earlierReports, MOST_TRIES, openReading, openRequest, sealReading, STALE } from "./reports";
import { seal } from "./seal";
import { settings } from "./settings";

const SAVE_EVERY = 1200;
const BEAT_EVERY = 15_000;
/** Of a chat that doesn't fit in one request, this much is read at a time, in tokens. */
const PART = 80_000;
/** And this much goes to the writer afterwards: the notes, what was marked, and the latest messages. */
const DESK = 160_000;
const PARTS_AT_ONCE = 4;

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
      doc = assemble(countedReport(material, request, past.read && firstNew(material.chat, past.read)), material);
    } else {
      const muttering = mutter(id, material, request);
      doc = await compose(id, material, request, past, openReading(row)?.notes ?? []);
      await muttering;
    }
    await run(
      "UPDATE reports SET status = 'done', doc = ?, reading = NULL, beat = ? WHERE id = ?",
      seal(`report:${id}:doc`, doc),
      Date.now(),
      id,
    );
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

/** Reads every message, and then writes. `kept` is what an earlier try wrote down before it was cut off. */
async function compose(id: string, material: Material, request: PlacedOrder, past: Past, kept: Notes[]): Promise<ReportDoc> {
  const { transcriptTokens } = settings();
  let saved = kept.length;
  const reader: Reader = {
    size: tokensIn,
    whole: transcriptTokens,
    part: Math.min(PART, transcriptTokens),
    desk: Math.min(DESK, transcriptTokens),
    word: 1.7,
    atOnce: PARTS_AT_ONCE,
    read: takeNotes,
    declined: (e) => e instanceof WritingProblem && e.code === "refused",
    keep: async (notes, progress) => {
      // As long as it gets somewhere it can be cut off any number of times.
      const further = notes.length > saved;
      saved = notes.length;
      const waiting = await run(
        `UPDATE reports SET reading = ?, beat = ?${further ? ", tries = 1" : ""} WHERE id = ? AND status = 'writing'`,
        sealReading(id, { notes, ...progress }),
        Date.now(),
        id,
      );
      // It has been deleted. Reading the rest would cost money and nobody would see it.
      if (!waiting) throw new WritingProblem("broken");
    },
  };
  let { prompt, read } = await readAll(material, request, past, reader, kept);
  let raw: string;
  try {
    raw = await draft(id, material, prompt);
  } catch (e) {
    // The model may take less at a time than expected. In parts it will fit.
    if (read.parts > 1 || !(e instanceof WritingProblem) || e.code !== "rejected") throw e;
    ({ prompt, read } = await readAll(material, request, past, { ...reader, whole: 0 }, kept));
    raw = await draft(id, material, prompt);
  }
  const doc = assemble(raw, material);
  if (doc.blocks.length < 3) throw new WritingProblem("cut");
  doc.title ||= material.chat.title;
  doc.read = read;
  return doc;
}

/** Writes, and saves what is there every second or so. Resolves to the whole text. */
async function draft(id: string, material: Material, prompt: Prompt): Promise<string> {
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
    return await write(prompt, (soFar) => {
      latest = soFar;
    });
  } finally {
    clearInterval(timer);
  }
}

async function mutter(id: string, material: Material, request: PlacedOrder): Promise<void> {
  const moments = momentsIn(material);
  if (!moments.length) return;
  const mutters = muttersFor(material, moments, await remark(mutterPrompt(material.chat, moments, request), moments.length), request);
  if (mutters.length) await run("UPDATE reports SET mutters = ? WHERE id = ?", seal(`report:${id}:mutters`, mutters), id);
}
