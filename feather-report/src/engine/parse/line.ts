import type { MessageKind, Notice, ParsedChat, RawMessage } from "../types";
import { asciiDigits, guessDateOrder, HALF_DAY_BEFORE, hour24, toDay, type DateParts } from "./dates";
import { withNotices } from "./notices";

/** "2026/01/05(月)", "2026.01.05 月曜日", "Mon, 01/05/2026" */
const DAY = /^(?:[^\d\s]{2,12},?\s)?(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})(?:\s?\(?[^\d\t]{1,12}\)?)?$/;
const LINE = new RegExp(
  String.raw`^(?:(${HALF_DAY_BEFORE})\s?)?(\d{1,2}):(\d{2})\s?([AaPp][Mm])?(\t|\s+)(.*)$`,
);

const MEDIA: [MessageKind, RegExp][] = [
  ["photo", /^\[(photo|写真|사진|照片|圖片|รูป)\]$/i],
  ["video", /^\[(video|動画|동영상|影片|วิดีโอ)\]$/i],
  ["sticker", /^\[(sticker|スタンプ|스티커|貼圖|สติกเกอร์)\]$/i],
  ["voice", /^\[(voice message|audio|ボイスメッセージ|음성 메시지|語音訊息)\]$/i],
  ["file", /^\[(file|ファイル|파일|檔案)\]$/i],
  ["contact", /^\[(contact|連絡先|연락처|聯絡資訊)\]$/i],
  ["place", /^\[(location|位置情報|위치정보|位置訊息)\]$/i],
];

/** What the app says in place of a message somebody took back, after their name. */
const UNSENT = /^(unsent a message|メッセージの送信を取り消しました|메시지 전송을 취소했습니다)/i;

export function looksLikeLine(text: string): boolean {
  const head = text.slice(0, 4000).replace(/^\ufeff/, "");
  if (/^\[LINE\]/.test(head)) return true;
  const lines = head.split(/\r?\n/);
  return lines.some((l) => DAY.test(l.trim())) && lines.filter((l) => /^\d{1,2}:\d{2}.*\t.+\t/.test(l)).length >= 2;
}

export function parseLine(text: string): ParsedChat {
  interface Draft {
    date: DateParts;
    minutes: number;
    from: string;
    body: string;
  }
  const lines = text.replace(/^\ufeff/, "").split(/\r?\n/);
  const heading = /^\[LINE\]\s*(?:chat history (?:with|in) )?"?(.+?)"?(?:とのトーク履歴|のトーク履歴|님과의 대화|與?的聊天記錄)?$/i.exec(
    lines[0] ?? "",
  );
  const drafts: Draft[] = [];
  let date: DateParts | null = null;
  let twelveHour = false;

  for (const raw of lines.slice(heading ? 1 : 0)) {
    const line = asciiDigits(raw.slice(0, 24)) + raw.slice(24);
    const day = DAY.exec(line.trim());
    if (day) {
      date = [Number(day[1]), Number(day[2]), Number(day[3])];
      continue;
    }
    const m = LINE.exec(line);
    if (!m || !date) {
      const last = drafts[drafts.length - 1];
      if (last && date) last.body += "\n" + raw;
      continue;
    }
    const [, before, h, min, after, , rest] = m;
    if (after) twelveHour = true;
    // Phone exports use tabs. The desktop app uses spaces, so the name ends at the first one.
    const split = rest.includes("\t") ? rest.indexOf("\t") : rest.indexOf(" ");
    drafts.push({
      date,
      minutes: hour24(Number(h), before ?? after) * 60 + Number(min),
      // Nobody's name, for "Yuki joined the chat."
      from: split < 1 ? "" : rest.slice(0, split).trim(),
      body: rest.slice(split + 1),
    });
  }

  const order = guessDateOrder(
    drafts.map((d) => d.date),
    twelveHour,
  );
  const found: (RawMessage | Notice)[] = [];
  for (const d of drafts) {
    const day = toDay(d.date, order);
    if (Number.isNaN(day)) continue;
    let body = d.body.trim();
    if (body.startsWith('"') && body.endsWith('"') && body.includes("\n")) body = body.slice(1, -1);
    const at = day + d.minutes * 60_000;
    if (!d.from || UNSENT.test(body)) {
      found.push([at, `${d.from} ${body}`]);
      continue;
    }
    let kind: MessageKind = body ? (MEDIA.find(([, re]) => re.test(body))?.[0] ?? "text") : "empty";
    if (/^☎/.test(body)) kind = /\d:\d{2}/.test(body) ? "call" : "missed";
    found.push({ at, from: d.from, text: kind === "text" ? body : "", kind });
  }
  return { source: "line", title: heading?.[1].trim() || null, messages: withNotices(found) };
}
