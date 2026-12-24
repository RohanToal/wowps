import type { Cut, MessageKind, Notice, ParsedChat, RawMessage } from "../types";
import {
  asciiDigits,
  guessDateOrder,
  HALF_DAY_AFTER,
  HALF_DAY_BEFORE,
  hour24,
  toDay,
  type DateParts,
} from "./dates";
import { withNotices } from "./notices";

const DATE = String.raw`(\d{1,4})\s?[./\-]\s?(\d{1,2})\s?[./\-]\s?(\d{1,4})\.?`;
const JOIN = String.raw`(?:[,،]|\s(?:às|à|at|um|om|kl\.?|klo|alle|ore))?\s*`;
const TIME = String.raw`(?:(${HALF_DAY_BEFORE})\s?)?(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s?(${HALF_DAY_AFTER}))?`;

/** iPhone: [05/01/2026, 14:06:32] Name: text */
const IPHONE = new RegExp(String.raw`^\[${DATE}${JOIN}${TIME}\]\s(.*)$`, "is");
/** Android: 05/01/2026, 14:06 - Name: text */
const ANDROID = new RegExp(String.raw`^${DATE}${JOIN}${TIME}\s[-–—]\s(.*)$`, "is");

const INVISIBLE = /[\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g;
/** WhatsApp for iPhone marks text it wrote itself with an invisible character after the name. */
const WRITTEN_BY_APP = /^.{0,60}?\]\s[^:]*:\s\u200e/;

interface Header {
  date: DateParts;
  clock: readonly [number, number, number];
  rest: string;
}

function readHeader(clean: string): Header | null {
  const first = clean.charCodeAt(0);
  if (first !== 91 /* [ */ && !(first >= 48 && first <= 57)) return null;
  const m = IPHONE.exec(clean) ?? ANDROID.exec(clean);
  if (!m) return null;
  const [, a, b, c, before, h, min, s, after, rest] = m;
  return {
    date: [Number(a), Number(b), Number(c)],
    clock: [hour24(Number(h), before ?? after), Number(min), Number(s ?? 0)],
    rest,
  };
}

export function looksLikeWhatsApp(text: string): boolean {
  const lines = text.slice(0, 20_000).split(/\r?\n/, 60);
  return lines.filter((l) => readHeader(cleanLine(l))).length >= 2;
}

function cleanLine(line: string): string {
  const clean = line.replace(INVISIBLE, "");
  // Only the date needs ASCII digits. Leave what people wrote alone.
  return asciiDigits(clean.slice(0, 40)) + clean.slice(40);
}

const DELETED =
  /^(this message was deleted|you deleted this message|diese nachricht wurde gelöscht|du hast diese nachricht gelöscht|ce message a été supprimé|vous avez supprimé ce message|se eliminó este mensaje|eliminaste este mensaje|este mensaje fue eliminado|questo messaggio è stato eliminato|hai eliminato questo messaggio|(esta |essa )?mensagem( foi)? apagada|você apagou esta mensagem|apagou esta mensagem|dit bericht (is|werd) verwijderd|(u|je) hebt? dit bericht verwijderd|bu mesaj silindi|bu mesajı sildiniz|meddelandet raderades|denne meldingen ble slettet|данное сообщение удалено|вы удалили данное сообщение|삭제된 메시지입니다|このメッセージは削除されました|此訊息已刪除|此消息已删除)\.?$/i;

const MISSED =
  /^(missed (group )?(voice|video) call|verpasster (sprach|video)anruf|appel (vocal|vidéo) manqué|llamada( de voz| de vídeo| de video)? perdida|chiamata (vocale |video )?persa|chamada de (voz|vídeo) perdida|gemiste (spraak|video)?oproep|cevapsız (sesli|görüntülü) arama)/i;

const CALLED =
  /^(voice call|video call|silenced voice call|sprachanruf|videoanruf|appel vocal|appel vidéo|llamada de voz|videollamada|chiamata vocale|videochiamata|chamada de voz|chamada de vídeo|spraakoproep|video-oproep|sesli arama|görüntülü arama)\b/i;

const PLACE =
  /^(live )?(location|ubicaci[oó]n|standort|position|localiza[cç][aã]o|posizione|locatie|konum)( shared| en tiempo real compartida)?\s?(:|$)/i;

const POLL = /^(poll|umfrage|sondage|encuesta|enquete|sondaggio|anket):\s*/i;

const EDITED = /\s*<[^<>]*(edited|bearbeitet|modifié|editad[oa]|modificato|bewerkt|düzenlendi|redigerat|redigert|изменено|편집|編集|编辑|編輯)[^<>]*>\s*$/i;

const ATTACHED_IPHONE = /^(?:([\s\S]*?)\s*)?<[^:<>\n]{3,24}:\s?([^<>\n]+\.\w{2,5})>$/;
const ATTACHED_ANDROID = /^([^\n()]{1,120}\.\w{2,5}) \([^()\n]{4,40}\)(?:\n([\s\S]*))?$/;
const OMITTED_ANDROID = /^<[^<>\n]{4,60}>$/;
const OMITTED_WITH_CAPTION = /^(<[^<>\n]{4,60}>)\n([\s\S]+)$/;

const MEDIA_WORDS: [MessageKind, RegExp][] = [
  ["gif", /\bgif\b/i],
  ["sticker", /sticker|autocollant|figurinha|adesivo|çıkartma|стикер|스티커|ステッカー|スタンプ|貼圖|贴纸|ملصق/i],
  ["video", /video|vidéo|vídeo|видео|동영상|비디오|動画|视频|影片|فيديو/i],
  ["voice", /audio|voice|sprach|vocal|voz|áudio|\bses\b|аудио|오디오|음성|音声|音频|語音|语音|صوت/i],
  ["photo", /image|photo|imagen|bild|immagine|imagem|afbeelding|foto|görüntü|resim|изображение|фото|이미지|사진|画像|图片|圖片|صورة/i],
  ["contact", /contact card|contact|kontakt|contacto|contatto|contato|kişi kartı/i],
  ["file", /document|dokument|documento|belge|документ|문서|文档|文件|مستند/i],
];

const OMITTED_WORDS =
  /omitted|weggelassen|ausgeschlossen|omitid[ao]|omis|absente?|omess[ao]|ocultad[ao]|ocult[ao]|weggelaten|dahil edilmedi|пропущен|생략|省略|忽略|utelat|utelämn|view once|einmal/i;

function kindFromFile(name: string): MessageKind {
  if (/STICKER|\bSTK-|\.webp$/i.test(name)) return "sticker";
  if (/GIF/.test(name) || /\.gif$/i.test(name)) return "gif";
  if (/\.(jpe?g|png|heic|heif)$/i.test(name)) return "photo";
  if (/\.(mp4|mov|3gp|mkv|avi)$/i.test(name)) return "video";
  if (/\.(opus|m4a|mp3|ogg|aac|amr|wav)$/i.test(name)) return "voice";
  if (/\.vcf$/i.test(name)) return "contact";
  return "file";
}

function kindFromWords(text: string): MessageKind {
  return MEDIA_WORDS.find(([, re]) => re.test(text))?.[0] ?? "media";
}

/** Works out what a message is. Null means the app wrote it, not a person. */
export function classify(
  text: string,
  writtenByApp: boolean,
): { kind: MessageKind; text: string } | null {
  const body = text.replace(EDITED, "").trim();
  // Android gives nothing but the name and the time for a call, and above several photos sent together.
  if (!body) return { kind: "empty", text: "" };
  if (DELETED.test(body)) return { kind: "deleted", text: "" };

  const short = body.length < 90;
  if (short || writtenByApp) {
    const file = ATTACHED_IPHONE.exec(body);
    if (file) return { kind: kindFromFile(file[2]), text: file[1] ?? "" };
    if (MISSED.test(body)) return { kind: "missed", text: "" };
    if (CALLED.test(body) && (writtenByApp || /\d/.test(body))) return { kind: "call", text: "" };
    if (OMITTED_ANDROID.test(body)) return { kind: kindFromWords(body), text: "" };
    if (PLACE.test(body) && (writtenByApp || /https?:\/\//.test(body))) return { kind: "place", text: "" };
  }
  const android = ATTACHED_ANDROID.exec(body);
  if (android) return { kind: kindFromFile(android[1]), text: android[2]?.trim() ?? "" };
  const captioned = OMITTED_WITH_CAPTION.exec(body);
  if (captioned && OMITTED_WORDS.test(captioned[1])) return { kind: kindFromWords(captioned[1]), text: captioned[2].trim() };
  if (POLL.test(body)) return { kind: "poll", text: body.replace(POLL, "").split("\n")[0] };

  if (writtenByApp) {
    // "image omitted", "sticker omitted" and friends. Anything else is a notice.
    return short && OMITTED_WORDS.test(body) ? { kind: kindFromWords(body), text: "" } : null;
  }
  return { kind: "text", text: body };
}

/** Android writes notices with no name in front. When one contains a colon it looks like a message. */
const NOTICE_NAME =
  /(["“”„«»]|\b(changed|created|added|removed|left|joined|pinned|hat|haben|a changé|cambió|ha cambiato|mudou|wijzigde)\b)/i;

/** Every chat begins with this one, and it's back whenever somebody gets a new phone. */
const ENCRYPTED =
  /end-to-end|security code|Ende-zu-Ende|Sicherheitsnummer|bout en bout|code de sécurité|extremo a extremo|código de seguridad|ponta a ponta|código de segurança|codice di sicurezza|beveiligingscode|uçtan uca|güvenlik kodu/i;

export function titleFromFileName(fileName: string): string | null {
  const base = fileName.replace(/\.(txt|zip)$/i, "").replace(/\s?\(\d+\)$/, "");
  const m =
    /whatsapp[\s_-]*(?:chat|sohbeti)?[\s_]*(?:with|mit|con|avec|com|met|med|ile|-|–)[\s_]+(.+)$/i.exec(base) ??
    /(?:discussion|conversa|conversación) (?:do |de )?whatsapp (?:avec|com|con) (.+)$/i.exec(base);
  return m ? m[1].replace(/_/g, " ").trim() || null : null;
}

/** WhatsApp exports the latest 40,000 messages and leaves out the rest. When photos come along, it's 10,000. */
function cutShort(bodies: string[]): Cut | undefined {
  const files = bodies.filter((b) => ATTACHED_ANDROID.test(b) || ATTACHED_IPHONE.test(b)).length;
  const most = files > 2 ? 10_000 : 40_000;
  return Math.abs(bodies.length - most) <= most / 80 ? { why: "most", most } : undefined;
}

export function parseWhatsApp(text: string, fileName = ""): ParsedChat {
  interface Draft {
    header: Header;
    from: string | null;
    body: string;
    /** The lines below the first one. */
    more: string;
    writtenByApp: boolean;
  }
  const drafts: Draft[] = [];
  let twelveHour = false;

  for (const line of text.split(/\r?\n/)) {
    const clean = cleanLine(line);
    const header = readHeader(clean);
    if (!header) {
      const last = drafts[drafts.length - 1];
      if (last) last.more += "\n" + clean;
      continue;
    }
    if (/\d\s?[ap]\.?\s?m\.?\s?(\]|[-–—])/i.test(clean.slice(0, 40))) twelveHour = true;
    const named = /^(.{1,80}?):(?:\s([\s\S]*))?$/.exec(header.rest);
    const from = named ? tidyName(named[1]) : null;
    drafts.push({
      header,
      from,
      body: named ? (named[2] ?? "") : header.rest,
      more: "",
      writtenByApp: WRITTEN_BY_APP.test(line),
    });
  }

  const order = guessDateOrder(
    drafts.map((d) => d.header.date),
    twelveHour,
  );
  const title = titleFromFileName(fileName);

  const spoken = new Map<string, number>();
  for (const d of drafts) if (d.from) spoken.set(d.from, (spoken.get(d.from) ?? 0) + 1);

  const lines: (RawMessage | Notice)[] = [];
  for (const { header, from, body, more, writtenByApp } of drafts) {
    const day = toDay(header.date, order);
    if (Number.isNaN(day)) continue;
    const [h, m, s] = header.clock;
    const at = day + ((h * 60 + m) * 60 + s) * 1000;
    const person = from && !(spoken.get(from)! <= 2 && NOTICE_NAME.test(from)) ? from : null;
    const what = person ? classify(body + more, writtenByApp) : null;
    const notice = (person ? body : header.rest) + more;
    if (what) lines.push({ at, from: person!, ...what });
    else if (!ENCRYPTED.test(notice)) lines.push([at, notice]);
  }
  const cut = cutShort(drafts.map((d) => d.body + d.more));
  return { source: "whatsapp", title, messages: withNotices(lines), ...(cut && { cut }) };
}

function tidyName(name: string): string {
  return name.replace(/^~\s?/, "").replace(/\s+/g, " ").trim();
}
