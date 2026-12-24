import type { MessageKind, Notice, ParsedChat, RawMessage } from "../types";
import { hour24 } from "./dates";
import { withNotices } from "./notices";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const EN_DATE = String.raw`(?:[A-Z][a-z]+day, )?([A-Z][a-z]{2,8})\.? (\d{1,2}), (\d{4})`;
const KO_DATE = String.raw`(\d{4})[년.]\s?(\d{1,2})[월.]\s?(\d{1,2})[일.]?`;
const CLOCK = String.raw`(?:(오전|오후)\s)?(\d{1,2}):(\d{2})(?:\s?([AP]M))?`;

/** Phones: "2026년 1월 5일 오후 2:06, 민수 : 안녕" */
const PHONE = new RegExp(String.raw`^(?:${KO_DATE}|${EN_DATE})(?: at|,)?\s${CLOCK},\s(.{1,60}?)\s:\s([\s\S]*)$`);
/** The same line with no speaker is a day heading, or something the app wrote. */
const PHONE_NOTICE = new RegExp(String.raw`^(?:${KO_DATE}|${EN_DATE})(?: at|,)?\s${CLOCK}(?:,\s(.*))?$`);
/** Windows: a dashed line for each day, then "[민수] [오후 2:06] 안녕" */
const PC_DAY = new RegExp(String.raw`^-{5,}\s(?:${KO_DATE}|${EN_DATE}).*-{5,}$`);
const PC_LINE = new RegExp(String.raw`^\[(.{1,60}?)\] \[${CLOCK}\] ([\s\S]*)$`);
/** Mac: a CSV with Date,User,Message */
const CSV_HEAD = /^\ufeff?"?Date"?,"?User"?,"?Message"?\r?\n/i;

const MEDIA: [MessageKind, RegExp][] = [
  ["photo", /^(사진( \d+장)?|photos?( \d+)?|\d+ photos)$/i],
  ["video", /^(동영상|video)$/i],
  ["sticker", /^(이모티콘|emoticon|emoji)$/i],
  ["voice", /^(음성메시지|voice (message|note))$/i],
  ["file", /^(파일|file)\s?:/i],
  ["place", /^(지도|위치|map|location)\s?:/i],
  ["contact", /^(연락처|contact)\s?:/i],
  ["deleted", /^(삭제된 메시지입니다|(this )?message (was )?deleted|deleted message)\.?$/i],
  ["missed", /^(부재중|missed|취소|canceled|cancelled)/i],
  ["call", /^(보이스톡|페이스톡|그룹콜|voice call|video call|call)( 해요| 종료)?( \d+:\d{2}(:\d{2})?)?$/i],
];

export function looksLikeKakao(text: string): boolean {
  if (CSV_HEAD.test(text)) return true;
  const lines = text.slice(0, 6000).split(/\r?\n/);
  return (
    /(카카오톡 대화|KakaoTalk Chats?)/i.test(lines.slice(0, 2).join(" ")) ||
    lines.filter((l) => PHONE.test(l)).length >= 2 ||
    lines.some((l) => PC_DAY.test(l))
  );
}

function dayFrom(m: RegExpExecArray, i: number): number {
  if (m[i]) return Date.UTC(Number(m[i]), Number(m[i + 1]) - 1, Number(m[i + 2]));
  const month = MONTHS.indexOf(m[i + 3].slice(0, 3).toLowerCase());
  return Date.UTC(Number(m[i + 5]), month, Number(m[i + 4]));
}

/** The time of day in a line from a phone. */
const clockIn = (m: RegExpExecArray): number => (hour24(Number(m[8]), m[7] ?? m[10]) * 60 + Number(m[9])) * 60_000;

/** A message, or something the app wrote when it has nobody's name on it. */
function read(at: number, from: string, body: string): RawMessage | Notice {
  const text = body.trim();
  if (!from.trim()) return [at, text];
  const kind = text ? (MEDIA.find(([, re]) => re.test(text))?.[0] ?? "text") : "empty";
  return { at, from: from.trim(), text: kind === "text" ? text : "", kind };
}

function parseCsv(text: string): RawMessage[] {
  const lines: (RawMessage | Notice)[] = [];
  const body = text.replace(CSV_HEAD, "");
  const row = /(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d),(?:"((?:[^"]|"")*)"|([^,\r\n]*)),(?:"((?:[^"]|"")*)"|([^\r\n]*))(?:\r?\n|$)/g;
  for (const m of body.matchAll(row)) {
    const at = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    lines.push(read(at, (m[7] ?? m[8]).replace(/""/g, '"'), (m[9] ?? m[10]).replace(/""/g, '"')));
  }
  return withNotices(lines);
}

export function parseKakao(text: string): ParsedChat {
  if (CSV_HEAD.test(text)) return { source: "kakaotalk", title: null, messages: parseCsv(text) };

  const lines = text.replace(/^\ufeff/, "").split(/\r?\n/);
  const head = lines[0] ?? "";
  const title =
    /^(.+?)(?:\s\d+)?\s?님과 카카오톡 대화/.exec(head)?.[1] ??
    /KakaoTalk Chats? with (.+)$/i.exec(head)?.[1] ??
    null;

  const drafts: { at: number; from: string; body: string }[] = [];
  let day = NaN;
  let open = false; // true while the last line can still continue
  for (const line of lines) {
    const pcDay = PC_DAY.exec(line);
    if (pcDay) {
      day = dayFrom(pcDay, 1);
      open = false;
      continue;
    }
    const phone = PHONE.exec(line);
    if (phone) {
      drafts.push({ at: dayFrom(phone, 1) + clockIn(phone), from: phone[11], body: phone[12] });
      open = true;
      continue;
    }
    const pc = Number.isNaN(day) ? null : PC_LINE.exec(line);
    if (pc) {
      const minutes = hour24(Number(pc[3]), pc[2] ?? pc[5]) * 60 + Number(pc[4]);
      drafts.push({ at: day + minutes * 60_000, from: pc[1], body: pc[6] });
      open = true;
      continue;
    }
    const notice = PHONE_NOTICE.exec(line);
    if (notice) {
      if (notice[11]) drafts.push({ at: dayFrom(notice, 1) + clockIn(notice), from: "", body: notice[11] });
      open = false;
      continue;
    }
    if (open) drafts[drafts.length - 1].body += "\n" + line;
  }
  return { source: "kakaotalk", title: title?.trim() || null, messages: withNotices(drafts.map((d) => read(d.at, d.from, d.body))) };
}
