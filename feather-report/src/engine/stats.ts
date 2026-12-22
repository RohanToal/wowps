import type { Chat, Message } from "./types";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
/** After six quiet hours, the next message starts a new conversation… */
const NEW_CONVERSATION = 6 * HOUR;
/** …unless nobody had answered yet. Then it stays open for two days, and a late reply is still a reply. */
const STILL_WAITING = 48 * HOUR;

export interface PersonStats {
  who: number;
  messages: number;
  /** Part of all messages, 0 to 1. */
  share: number;
  words: number;
  photos: number;
  voice: number;
  stickers: number;
  deleted: number;
  questions: number;
  laughs: number;
  sorries: number;
  loves: number;
  emojis: [string, number][];
  /** Conversations this person opened. */
  started: number;
  /** Conversations someone else opened where this person was first to answer. */
  answered: number;
  /** Median minutes before that first answer. Only for chats between two people. */
  replyMinutes: number | null;
  /** Wrote again in the same conversation after an hour or more with nobody answering. */
  chased: number;
  /** Sent between midnight and 5am. */
  nights: number;
  longest: { id: number; words: number } | null;
  /** Words they use far more than everyone else here. */
  favourites: [string, number][];
  /** Whole messages they send again and again. */
  repeats: [string, number][];
  hours: number[];
}

export interface Stats {
  total: number;
  from: number;
  to: number;
  daysSpanned: number;
  daysActive: number;
  longestStreak: number;
  conversations: number;
  people: PersonStats[];
  timeline: { unit: "week" | "month"; buckets: { start: number; counts: number[] }[] };
  weekdays: number[];
  busiest: { day: number; count: number };
  silence: { days: number; from: number; to: number; brokenBy: number; id: number } | null;
  /** The chat cut into three equal stretches of time. Null when it is too short to compare. */
  thirds: [Era, Era, Era] | null;
}

export interface Era {
  from: number;
  to: number;
  messages: number;
  perDay: number;
  shares: number[];
  started: number[];
  replyMinutes: (number | null)[];
}

const LAUGH =
  /\b(?:(?:ha|he|hi|ah|ja|je|ji|ka){2,}h?|lo+l|lmf?ao|rofl|kk+|mdr+|ptdr+|xd+|rs{2,}|w{3,}|хах\S*|555+)\b|ㅋㅋ|ㅎㅎ|笑|草|[😂🤣😹💀]/iu;
const SORRY =
  /\b(?:sorry|apolog\w+|perd[oó]n\w*|disculpa\w*|lo siento|désolée?|pardon|entschuldig\w*|tut mir leid|scusa\w*|mi dispiace|desculp\w+|sorri|özür|üzgünüm|przepraszam|извини\w*|прости\w*)\b|미안|죄송|ごめん|すみません|对不起|對不起|抱歉|آسف/iu;
const LOVE =
  /\b(?:(?:love|luv|adore) (?:you|u|ya)|ily|te (?:amo|quiero|adoro)|je t.aime|ich liebe dich|hab dich lieb|hdl|ti amo|ti voglio bene|tvb|eu te amo|ik hou van je|seni seviyorum|kocham ci[eę]|люблю тебя)\b|사랑해|愛してる|大好き|爱你|愛你|أحبك|بحبك/iu;
const EMOJI =
  /\p{Regional_Indicator}{2}|(?![©®™])\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})?(?:\u200d\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})?)*/gu;
const WORD = /[\p{L}\p{N}][\p{L}\p{M}\p{N}'’]*/gu;
/** Scripts that don't put spaces between words. */
const UNSPACED = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/;
const QUESTION = /[?？؟]/;
const LINK = /https?:\/\/\S+/g;

export function countWords(text: string): number {
  const spaced = text.match(WORD)?.length ?? 0;
  if (!UNSPACED.test(text)) return spaced;
  // Two characters to a word is close enough for counting.
  return Math.max(spaced, Math.round((text.match(/[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/g)?.length ?? 0) / 2));
}

export const emojisIn = (text: string): string[] => text.match(EMOJI) ?? [];

/** Splits a chat into conversations. */
export function conversationsIn(messages: Message[]): [start: number, end: number][] {
  if (!messages.length) return [];
  const runs: [number, number][] = [];
  let start = 0;
  let answered = false;
  for (let i = 1; i < messages.length; i++) {
    const gap = messages[i].at - messages[i - 1].at;
    if (gap > (answered ? NEW_CONVERSATION : STILL_WAITING)) {
      runs.push([start, i]);
      start = i;
      answered = false;
    } else if (messages[i].who !== messages[start].who) answered = true;
  }
  runs.push([start, messages.length]);
  return runs;
}

interface Opening {
  by: number;
  /** Who answered first, and how long that took. */
  answer: { by: number; minutes: number } | null;
}

function openings(messages: Message[], runs: [number, number][]): Opening[] {
  return runs.map(([start, end]) => {
    const { who: by, at } = messages[start];
    for (let i = start + 1; i < end; i++) {
      if (messages[i].who !== by) return { by, answer: { by: messages[i].who, minutes: (messages[i].at - at) / MINUTE } };
    }
    return { by, answer: null };
  });
}

/** Median wait for each person's first answer, or null when there are too few to say. */
function waits(opened: Opening[], n: number): (number | null)[] {
  return Array.from({ length: n }, (_, who) => {
    const list = opened.flatMap((o) => (o.answer?.by === who ? [o.answer.minutes] : []));
    return list.length >= 4 ? median(list) : null;
  });
}

const median = (list: number[]): number | null => {
  if (list.length === 0) return null;
  const sorted = [...list].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const top = (counts: Map<string, number>, n: number, least = 1): [string, number][] =>
  [...counts]
    .filter(([, c]) => c >= least)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);

const bump = <K>(map: Map<K, number>, key: K, by = 1) => map.set(key, (map.get(key) ?? 0) + by);

export function dayOf(at: number): number {
  return Math.floor(at / DAY);
}

export function measure(chat: Chat): Stats {
  const { messages, people } = chat;
  const n = people.length;
  const zeros = () => new Array<number>(n).fill(0);
  const list: PersonStats[] = people.map((p) => ({
    who: p.id,
    messages: 0,
    share: 0,
    words: 0,
    photos: 0,
    voice: 0,
    stickers: 0,
    deleted: 0,
    questions: 0,
    laughs: 0,
    sorries: 0,
    loves: 0,
    emojis: [],
    started: 0,
    answered: 0,
    replyMinutes: null,
    chased: 0,
    nights: 0,
    longest: null,
    favourites: [],
    repeats: [],
    hours: new Array<number>(24).fill(0),
  }));
  const emojis = people.map(() => new Map<string, number>());
  const wordCounts = people.map(() => new Map<string, number>());
  const phrases = people.map(() => new Map<string, number>());
  const perDay = new Map<number, number>();
  const weekdays = new Array<number>(7).fill(0);

  const from = messages[0]?.at ?? 0;
  const to = messages[messages.length - 1]?.at ?? 0;
  const unit = to - from < 150 * DAY ? "week" : "month";
  const buckets = new Map<number, number[]>();
  for (let at = bucketStart(from, unit); at <= to; at = nextBucket(at, unit)) buckets.set(at, zeros());

  let silence: Stats["silence"] = null;
  messages.forEach((m, i) => {
    const p = list[m.who];
    const when = new Date(m.at);
    const hour = when.getUTCHours();
    p.messages++;
    p.hours[hour]++;
    if (hour < 5) p.nights++;
    bump(perDay, dayOf(m.at));
    weekdays[(when.getUTCDay() + 6) % 7]++; // Monday first
    buckets.get(bucketStart(m.at, unit))![m.who]++;

    if (m.kind === "photo" || m.kind === "video" || m.kind === "media") p.photos++;
    if (m.kind === "voice") p.voice++;
    if (m.kind === "sticker" || m.kind === "gif") p.stickers++;
    if (m.kind === "deleted") p.deleted++;

    const before = messages[i - 1];
    if (before) {
      const gap = m.at - before.at;
      if (gap > DAY && (!silence || gap > silence.to - silence.from)) {
        silence = { days: Math.floor(gap / DAY), from: before.at, to: m.at, brokenBy: m.who, id: i };
      }
    }

    if (!m.text) return;
    const text = m.text.replace(LINK, " ");
    const words = countWords(text);
    p.words += words;
    if (words > 0 && (!p.longest || words > p.longest.words)) p.longest = { id: i, words };
    if (QUESTION.test(text)) p.questions++;
    if (LAUGH.test(text)) p.laughs++;
    if (SORRY.test(text)) p.sorries++;
    if (LOVE.test(text)) p.loves++;
    for (const e of emojisIn(text)) bump(emojis[m.who], e);
    if (!UNSPACED.test(text)) {
      for (const w of text.toLowerCase().match(WORD) ?? []) if (w.length > 2 && !/^\d/.test(w)) bump(wordCounts[m.who], w);
    }
    if (words >= 2 && words <= 7 && text.length <= 48) {
      bump(phrases[m.who], text.toLowerCase().replace(/[.!?…,]+$/g, "").replace(/\s+/g, " ").trim());
    }
  });

  const runs = conversationsIn(messages);
  const pair = list.filter((p) => p.messages > 0).length === 2;
  const opened = openings(messages, runs);
  for (const { by, answer } of opened) {
    list[by].started++;
    if (answer) list[answer.by].answered++;
  }
  for (const [start, end] of runs) {
    for (let i = start + 1; i < end; i++) {
      if (messages[i].who === messages[i - 1].who && messages[i].at - messages[i - 1].at >= HOUR) list[messages[i].who].chased++;
    }
  }
  const usual = waits(opened, n);
  const everyone = new Map<string, number>();
  for (const counts of wordCounts) for (const [w, c] of counts) bump(everyone, w, c);
  const sum = (counts: Map<string, number>) => [...counts.values()].reduce((a, b) => a + b, 0);
  const allWords = sum(everyone);

  list.forEach((p, i) => {
    p.share = messages.length ? p.messages / messages.length : 0;
    p.emojis = top(emojis[i], 6);
    p.replyMinutes = pair ? usual[i] : null;
    p.repeats = top(phrases[i], 5, 4);
    p.favourites = favouriteWords(wordCounts[i], sum(wordCounts[i]), everyone, allWords);
  });

  let busiest = { day: from, count: 0 };
  let longestStreak = 0;
  let streak = 0;
  let last = NaN;
  for (const [day, count] of perDay) {
    if (count > busiest.count) busiest = { day: day * DAY, count };
    streak = day === last + 1 ? streak + 1 : 1;
    longestStreak = Math.max(longestStreak, streak);
    last = day;
  }

  return {
    total: messages.length,
    from,
    to,
    daysSpanned: dayOf(to) - dayOf(from) + 1,
    daysActive: perDay.size,
    longestStreak,
    conversations: runs.length,
    people: list,
    timeline: { unit, buckets: [...buckets].map(([start, counts]) => ({ start, counts })) },
    weekdays,
    busiest,
    silence,
    thirds: inThirds(messages, n, pair),
  };
}

function bucketStart(at: number, unit: "week" | "month"): number {
  const d = new Date(at);
  if (unit === "month") return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  return (dayOf(at) - ((d.getUTCDay() + 6) % 7)) * DAY;
}

function nextBucket(at: number, unit: "week" | "month"): number {
  if (unit === "week") return at + 7 * DAY;
  const d = new Date(at);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
}

/** Words that say nothing about anyone. English first, then the short glue of other languages. */
const COMMON = new Set(
  `the and that this with have has had was were are you your yours for not but what when who why how all any can can't
  could should would will just from they them then than there their it's its i'm i've i'll i'd don't didn't doesn't isn't
  that's what's he's she's we're you're out get got she him her his our one about like some been did does going know
  que não nao para por con una los las del pero como más mas está esta sí uma com você voce pra der die das und ich
  nicht ist ein eine mit auf auch aber wie les des est pas une dans pour sur mais che non per sono una het een van niet
  dat ik je en bir ve bu için çok не что это как на`.split(/\s+/),
);

/** Log-odds with a small prior, so one odd word used twice doesn't win. */
function favouriteWords(
  mine: Map<string, number>,
  mineTotal: number,
  all: Map<string, number>,
  allTotal: number,
): [string, number][] {
  const others = allTotal - mineTotal;
  if (mineTotal < 50 || others < 50) return [];
  const scored: [string, number, number][] = [];
  for (const [word, count] of mine) {
    if (count < 4 || COMMON.has(word)) continue;
    const rest = (all.get(word) ?? 0) - count;
    const score = Math.log((count + 0.5) / (mineTotal + 1)) - Math.log((rest + 1.5) / (others + 3));
    if (score > 0.9) scored.push([word, count, score * Math.sqrt(count)]);
  }
  return scored
    .sort((a, b) => b[2] - a[2])
    .slice(0, 6)
    .map(([word, count]) => [word, count]);
}

function inThirds(messages: Message[], n: number, pair: boolean): Stats["thirds"] {
  if (messages.length < 150) return null;
  const from = messages[0].at;
  const third = (messages[messages.length - 1].at - from) / 3;
  if (third < 15 * DAY) return null;
  const eras = [0, 1, 2].map((k): Era => {
    const [a, b] = [from + third * k, from + third * (k + 1)];
    const part = messages.filter((m) => m.at >= a && (m.at < b || (k === 2 && m.at <= b)));
    const counts = new Array<number>(n).fill(0);
    const started = new Array<number>(n).fill(0);
    for (const m of part) counts[m.who]++;
    const opened = openings(part, conversationsIn(part));
    for (const o of opened) started[o.by]++;
    return {
      from: a,
      to: b,
      messages: part.length,
      perDay: part.length / (third / DAY),
      shares: counts.map((c) => (part.length ? c / part.length : 0)),
      started,
      replyMinutes: waits(opened, n).map((w) => (pair ? w : null)),
    };
  });
  return eras.every((e) => e.messages >= 30) ? (eras as [Era, Era, Era]) : null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function shortDate(at: number): string {
  const d = new Date(at);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function longDate(at: number): string {
  return `${WEEKDAYS[(new Date(at).getUTCDay() + 6) % 7]} ${shortDate(at)}`;
}

export function clock(at: number): string {
  const d = new Date(at);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** 4 min, 2 h 10 min, 3 days */
export function duration(minutes: number): string {
  if (minutes < 1) return "under a minute";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 60 * 24) {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return m && h < 10 ? `${h} h ${m} min` : `${h} h`;
  }
  const days = Math.round(minutes / 60 / 24);
  return days === 1 ? "1 day" : `${days} days`;
}

export const thousands = (n: number) => Math.round(n).toLocaleString("en-GB");
export const percent = (share: number) => `${Math.round(share * 100)}%`;

/**
 * The counts, in plain words. The writer is given these so it never has to count for itself,
 * and any number it prints is checked against them.
 */
export function facts(chat: Chat, stats: Stats): string[] {
  const name = (id: number) => chat.people[id].name;
  const out: string[] = [
    `${thousands(stats.total)} messages from ${shortDate(stats.from)} to ${shortDate(stats.to)}: ${thousands(stats.daysSpanned)} days, with messages on ${thousands(stats.daysActive)} of them. Longest run of days in a row: ${stats.longestStreak}.`,
    `${thousands(stats.conversations)} separate conversations. A new one starts after six quiet hours, or after two days if nobody had answered.`,
    `Busiest day: ${longDate(stats.busiest.day)}, ${thousands(stats.busiest.count)} messages.`,
  ];
  if (stats.silence && stats.silence.days >= 2) {
    out.push(
      `Longest silence: ${stats.silence.days} days, ${shortDate(stats.silence.from)} to ${shortDate(stats.silence.to)}. ${name(stats.silence.brokenBy)} broke it with #${stats.silence.id + 1}.`,
    );
  }
  const quiet = stats.people.length > 14 ? stats.people.slice(14) : [];
  for (const p of stats.people.slice(0, 14)) {
    if (!p.messages) continue;
    const parts = [
      `${thousands(p.messages)} messages (${percent(p.share)})`,
      `${thousands(p.words)} words`,
      `started ${p.started} conversations`,
      p.answered > 0 && `was first to answer in ${p.answered}`,
      p.replyMinutes !== null && `usually takes ${duration(p.replyMinutes)} to answer when the other one starts`,
      p.chased > 0 && `wrote again after an hour or more with no answer: ${p.chased}`,
      p.questions > 0 && `${p.questions} messages with a question`,
      p.laughs > 0 && `laughed in ${p.laughs}`,
      p.sorries > 0 && `said sorry in ${p.sorries}`,
      p.loves > 0 && `said "love you" in ${p.loves}`,
      p.photos > 0 && `${p.photos} photos or videos`,
      p.voice > 0 && `${p.voice} voice notes`,
      p.stickers > 0 && `${p.stickers} stickers or GIFs`,
      p.deleted > 0 && `deleted ${p.deleted}`,
      p.nights > 0 && `${p.nights} sent between midnight and 5am`,
      p.longest && p.longest.words > 40 && `longest message #${p.longest.id + 1} at ${p.longest.words} words`,
      p.emojis.length > 0 && `top emoji ${p.emojis.slice(0, 4).map(([e, c]) => `${e} ${c}`).join(", ")}`,
      p.favourites.length > 0 && `words they use more than others: ${p.favourites.map(([w, c]) => `${w} (${c})`).join(", ")}`,
      p.repeats.length > 0 && `sends again and again: ${p.repeats.map(([t, c]) => `"${t}" (${c})`).join(", ")}`,
    ].filter(Boolean);
    out.push(`${name(p.who)}: ${parts.join("; ")}.`);
  }
  if (quiet.length) out.push(`${quiet.length} more people wrote ${thousands(quiet.reduce((s, p) => s + p.messages, 0))} messages between them.`);
  stats.thirds?.forEach((era, i) => {
    const people = stats.people
      .filter((p) => p.share >= 0.05)
      .slice(0, 6)
      .map((p) => {
        const reply = era.replyMinutes[p.who];
        return `${name(p.who)} ${percent(era.shares[p.who])} of messages, started ${era.started[p.who]} conversations${reply === null ? "" : `, takes ${duration(reply)} to answer`}`;
      });
    out.push(
      `${["First", "Middle", "Last"][i]} third, ${shortDate(era.from)} to ${shortDate(era.to)}: ${era.perDay.toFixed(1)} messages a day; ${people.join("; ")}.`,
    );
  });
  return out;
}
