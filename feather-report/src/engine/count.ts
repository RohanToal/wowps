import type { Species } from "./birds";
import { hanging, laughedAt, mentioning, pairsIn, plans, saying } from "./finds";
import { CASES, SAFE_NOTE, UNSAFE, type FollowUpId } from "./followups";
import type { Material, Part } from "./material";
import { findMoments } from "./moments";
import type { Order } from "./prompts";
import {
  conversationsIn,
  countWords,
  DAY,
  duration,
  longDate,
  percent,
  shortDate,
  thousands,
  type Era,
  type PersonStats,
  type Stats,
} from "./stats";
import type { Chat } from "./types";
import type { WriterId } from "./writers";

/**
 * Reports made from numbers alone, for a copy of the app that has no AI connected. Every follow-up has
 * one, from any of the three. They are written in the same marks as real ones, and they say what they are.
 */
export function countedReport({ chat, parts }: Material, order: Order, read: number | null = null): string {
  const hand = HAND[order.writer];
  const plan = parts.length > 1 ? across(parts) : PLANS[order.about ?? "first"](counter(chat, parts[0].stats), order, read);
  return [
    `TITLE: ${plan.title}`,
    `DEK: ${plan.dek ? `${plan.dek} ${hand.aside}` : hand.opening}`,
    "",
    ...onlyOnce(plan.sections).flatMap((s) => s.flatMap((line) => [line, ""])),
    `[[verdict | ${plan.end ?? hand.ending}]]`,
  ].join("\n");
}

/** Sections are put together from the same parts, so a chart or a message could turn up twice. It's shown the first time. */
function onlyOnce(sections: string[][]): string[][] {
  const charts = new Set<string>();
  const shown: [from: number, to: number][] = [];
  const isNew = (line: string) => {
    if (line.startsWith("[[chart")) return !charts.has(line) && Boolean(charts.add(line));
    const range = /^\[\[(\d+)-(\d+)/.exec(line);
    if (!range) return true;
    const [from, to] = [Number(range[1]), Number(range[2])];
    if (shown.some(([a, b]) => from <= b && to >= a)) return false;
    shown.push([from, to]);
    return true;
  };
  return sections.map((s) => s.filter(isNew)).filter((s) => s.length > 1);
}

const HAND: Record<WriterId, { opening: string; aside: string; ending: string }> = {
  frank: {
    opening: "Nobody has read this chat yet. This is what can be said from the numbers alone.",
    aside: "Nobody has read a word of it yet.",
    ending: `That is as far as counting goes. It can't tell you why anyone went quiet, or whether "fine" was fine. For that, someone has to read it.`,
  },
  margot: {
    opening: "I have counted this chat and not read it, so be careful with what the numbers seem to say.",
    aside: "I have only counted so far, not read.",
    ending: "Counting knows who wrote and when. It has no idea what any of it meant to you. I would need to read it for that.",
  },
  bruce: {
    opening: "Numbers only. I haven't read a word of it.",
    aside: "Numbers only. I haven't read a word.",
    ending: "That's the score. What to do about it takes someone who has read the thing.",
  },
};

interface Plan {
  title: string;
  dek?: string;
  /** Each starts with its heading. One with nothing under the heading is left out. */
  sections: string[][];
  end?: string;
}

type Counter = ReturnType<typeof counter>;

const answerTo = (order: Order, ask: string) => order.answers?.find((a) => a.ask === ask);

const PLANS: Record<FollowUpId | "first", (c: Counter, order: Order, read: number | null) => Plan> = {
  first: (c) => ({
    title: `${thousands(c.stats.total)} messages, counted`,
    sections: [c.talking(), c.first(), c.when(), c.silence(), c.habits(), c.places()],
  }),

  second: (c, order, read) =>
    read === null
      ? PLANS.first(c, order, read)
      : { title: "The same chat, counted again", sections: [c.first(), c.talking(), c.laughs(3), c.waiting(), c.sorries(2), c.habits(), c.when()] },

  question: (c, order) => {
    const places = mentioning(c.chat, answerTo(order, "question")?.words ?? "");
    return {
      title: "Where it comes up",
      dek: "Counting can't answer a question. It can find where the same words turn up.",
      sections: [
        places.length
          ? ["## The nearest things in the chat", "These use the words in your question, and no two are from the same conversation.", ...places.map((id) => c.quote(id - 1, id + 2))]
          : [
              "## Not in those words",
              "None of the words in your question are in the messages. Either nobody has said it, or they said it some other way.",
              c.quote(c.chat.messages.length - 4, c.chat.messages.length - 1, "The latest"),
            ],
        c.talking(),
      ],
    };
  },

  change: (c) => ({ title: "Then and now, counted", sections: [c.eras(), c.ends(), c.silence()] }),

  even: (c) => ({ title: "Who does what, added up", sections: [c.scale(), c.talking(), c.first()] }),

  argument: (c) => ({
    title: "Every sorry in the chat",
    dek: "An argument doesn't show up in a count. What comes after one does.",
    sections: [c.sorries(5), c.silence(), c.waiting(3)],
  }),

  unsaid: (c) => {
    const waiting = c.waiting(6);
    return {
      title: waiting.length ? "The questions still waiting" : "Nothing left hanging, by this count",
      sections: [
        waiting.length ? waiting : ["## No question left hanging", "Nobody in here asked something and then heard nothing for hours. By this count, that is. Being answered and getting an answer are two different things."],
        c.deleted(),
        c.silence(),
        c.last(),
      ],
    };
  },

  love: (c) => ({ title: "What was said out loud", sections: [c.loves(), c.small(), c.laughs(2), c.first()] }),

  close: (c) => ({
    title: c.other === null ? "Who follows whom" : "How often, how long, how late",
    sections: [c.pairs(), c.regular(), c.laughs(3), c.talking()],
  }),

  like: (c, order) => {
    const who = c.other ?? c.find(answerTo(order, "who")?.picks[0]);
    return {
      title: "The signs that can be counted",
      dek: "None of this proves anything. It only leans.",
      sections: who === null ? [c.eachAndYou(), c.pairs(), c.first()] : [c.signs(who), c.eras(), c.other === null ? c.eachAndYou() : c.first()],
    };
  },

  stay: (c, order) =>
    answerTo(order, "safe")?.picks.some((p) => UNSAFE.includes(p))
      ? {
          title: "This needs a person, not a count",
          dek: "You said you don't always feel safe. Counting messages has nothing useful to say about that.",
          sections: [["## Before anything else", SAFE_NOTE]],
          end: "Show someone you trust the messages that worry you. You don't have to have decided anything first.",
        }
      : {
          title: "What the numbers can say, which isn't much",
          dek: "Nobody should decide this by counting.",
          sections: [c.eras(), c.first(), c.sorries(3)],
          end: "None of these figures knows what it's like to be you in this. Show someone you trust the parts you keep going back to.",
        },

  mine: (c) => ({ title: "You, counted", sections: [c.portrait(c.me), c.longest(c.me), c.first(), c.waiting(3, c.me), c.laughs(3, c.me)] }),

  person: (c, order) => {
    const who = c.other ?? c.find(answerTo(order, "who")?.picks[0]) ?? c.ranked.find((p) => p.who !== c.me)?.who ?? c.me;
    return {
      title: `${c.chat.people[who].name}, counted`,
      sections: [c.portrait(who), c.longest(who), c.beside(who), c.laughs(3, who), c.waiting(3, who)],
    };
  },

  roles: (c) => ({ title: "Parts, handed out by the numbers", sections: [c.parts(), c.pairs(), c.first()] }),

  decide: (c) => ({ title: "Decisions, going by the numbers", sections: [c.deciding(), c.proposals(4), c.waiting(3)] }),

  say: (c) => ({
    title: "When to send it, at least",
    dek: "Counting can't write you a message.",
    sections: [c.last(), c.timing(), c.asking(), c.waiting(3, c.me)],
    end: "Write it the way you'd say it, send it at a good hour, and ask for one thing. The words themselves need someone who has read the chat.",
  }),

  case: (c, order) => {
    const answer = answerTo(order, "case");
    const pick = answer?.picks[0];
    const about = pick && pick !== CASES.any ? pick : answer?.words || c.mystery();
    const known = Object.values(CASES).includes(about);
    const evidence: Record<string, () => string[][]> = {
      [CASES.charge]: () => [c.deciding(), c.scale(), c.pairs(), c.talking()],
      [CASES.plans]: () => [c.proposals(5), c.waiting(3), c.deciding()],
      [CASES.silent]: () => [c.quietest(), c.talking(), c.pairs()],
      [CASES.chat]: () => [c.eras(), c.ends(), c.silence()],
    };
    const own = () => [["## Where it comes up", ...mentioning(c.chat, about).map((id) => c.quote(id - 1, id + 2))], c.deciding(), c.waiting(3)];
    return {
      title: "The case, by the numbers",
      dek: `The case: ${(known ? about.replace(/^./, (first) => first.toLowerCase()) : about).replace(/[.?!]+$/, "")}. A count can lay out evidence and can't convict anyone.`,
      sections: (known ? evidence[about] : own)(),
    };
  },

  awards: (c) => ({ title: "Awards nobody had to judge", sections: [c.awards(), c.laughs(2)] }),

  best: (c) => ({ title: "The best of it, by the numbers", sections: [c.laughs(6), c.anyLove ? c.loves() : [], c.busiest(), c.ends()] }),

  since: (c, _, read) => ({ title: "What's new, counted", sections: [c.news(read), c.last(), c.waiting(2)] }),

  // Read with others, this is written by across() below. With one chat there is still something to say about the reader.
  across: (c, order, read) => PLANS.mine(c, order, read),
};

const HEARTS = /[❤♥💕💖💗💘💙💚💛💜💞💓🧡🖤🤍🤎🥰😍😘]/u;
const PARTS_OF_DAY: [name: string, from: number, to: number][] = [
  ["in the morning", 5, 12],
  ["in the afternoon", 12, 17],
  ["in the evening", 17, 23],
  ["at night", 23, 29],
];
const partOfDay = (hour: number) => PARTS_OF_DAY.find(([, a, b]) => (hour < 5 ? hour + 24 : hour) >= a && (hour < 5 ? hour + 24 : hour) < b)![0];
const hourName = (h: number) => (h === 0 ? "midnight" : h === 12 ? "noon" : h < 12 ? `${h}am` : `${h - 12}pm`);
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${thousands(n)} times`);
const many = (n: number, one: string, more = `${one}s`) => `${thousands(n)} ${n === 1 ? one : more}`;
const listed = (list: string[]) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`);
const capital = (text: string) => text.replace(/^./, (first) => first.toUpperCase());
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1];
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
/** "starts more" for someone else is "start more" for you. */
const toYou = (doing: string) => doing.replace(/^(\w+)s\b/, "$1");
/** Positions that are far enough apart to be quoted with what comes around them. */
const apart = (ids: number[], gap: number): number[] => ids.reduce<number[]>((kept, id) => (kept.length && id - kept[kept.length - 1] < gap ? kept : [...kept, id]), []);
/** Some of a long list, spread evenly over it. */
const spread = <T>(list: T[], most: number): T[] =>
  list.length <= most ? list : Array.from({ length: most }, (_, i) => list[Math.round((i * (list.length - 1)) / Math.max(1, most - 1))]);

interface Award {
  title: string;
  bird: Species;
  value: (p: PersonStats) => number;
  /** Below this it isn't worth mentioning. */
  least: number;
  why: (p: PersonStats) => string;
}

/** Things that can be said about a chat by counting. Each is a section: a heading, and what goes under it. */
function counter(chat: Chat, stats: Stats) {
  const { messages, people, me } = chat;
  const isMe = (id: number) => id === me;
  const name = (id: number) => (isMe(id) ? "you" : people[id].name);
  const Name = (id: number) => (isMe(id) ? "You" : people[id].name);
  const does = (id: number, you: string, they: string) => (isMe(id) ? you : they);
  const ranked = stats.people.filter((p) => p.messages > 0).sort((a, b) => b.messages - a.messages);
  const other = people.length === 2 ? people.find((p) => p.id !== me)!.id : null;
  const runs = conversationsIn(messages);
  const jokes = laughedAt(chat);
  const top = (value: (p: PersonStats) => number) => [...ranked].sort((a, b) => value(b) - value(a))[0];

  const quote = (from: number, to: number, caption = "") => {
    const [a, b] = [Math.max(0, from), Math.min(messages.length - 1, to)];
    return `[[${a + 1}-${b + 1}${caption && ` | ${caption}`}]]`;
  };
  /** Who wrote these, the most first: "you 12, Eli 3" */
  const whose = (ids: number[], most = 5) => {
    const counts = new Map<number, number>();
    for (const id of ids) counts.set(messages[id].who, (counts.get(messages[id].who) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, most);
  };
  /** ", all from Eli", or ": Eli 3 and you 1" */
  const by = (ids: number[]) => {
    const list = whose(ids);
    return list.length > 1 ? `: ${listed(list.map(([id, n]) => `${name(id)} ${n}`))}` : `, ${ids.length > 1 ? "all " : ""}from ${name(list[0][0])}`;
  };

  const lastWords = new Map<number, number>();
  for (const [, end] of runs) lastWords.set(messages[end - 1].who, (lastWords.get(messages[end - 1].who) ?? 0) + 1);
  const lastWord = (id: number) => lastWords.get(id) ?? 0;
  const gotLaughs = (id: number) => jokes.filter((j) => messages[j.id].who === id).length;
  /** How often this person laughed at something the reader wrote. */
  const laughedAtYou = (id: number) => jokes.filter((j) => isMe(messages[j.id].who) && j.by.includes(id)).length;

  const habitsOf = (p: PersonStats): string[] =>
    [
      p.favourites.length > 1 && `${does(p.who, "lean", "leans")} on ${p.favourites.slice(0, 3).map(([w]) => `“${w}”`).join(", ")}`,
      p.repeats[0] && `${does(p.who, "have", "has")} sent “${p.repeats[0][0]}” ${times(p.repeats[0][1])}`,
      p.sorries > 2 && `${does(p.who, "say", "says")} sorry in ${p.sorries} messages`,
      p.emojis[0] && p.emojis[0][1] > 4 && `${does(p.who, "reach", "reaches")} for ${p.emojis[0][0]} most`,
    ].filter((b): b is string => Boolean(b));

  const awards: Award[] = [
    { title: "Most to say", bird: "parrot", value: (p) => p.messages, least: 1, why: (p) => `${many(p.messages, "message")}, ${percent(p.share)} of the whole chat.` },
    { title: "First through the door", bird: "rooster", value: (p) => p.started, least: 2, why: (p) => `Started ${many(p.started, "conversation")}.` },
    { title: "The last word", bird: "crow", value: (p) => lastWord(p.who), least: 2, why: (p) => `Wrote the final message in ${many(lastWord(p.who), "conversation")}.` },
    { title: "The night shift", bird: "owl", value: (p) => p.nights, least: 3, why: (p) => `${many(p.nights, "message")} between midnight and five in the morning.` },
    { title: "Keeps knocking", bird: "woodpecker", value: (p) => p.chased, least: 2, why: (p) => `Wrote again ${times(p.chased)} after an hour or more with no answer.` },
    { title: "Asks the most", bird: "magpie", value: (p) => p.questions, least: 3, why: (p) => `${many(p.questions, "message")} with a question.` },
    { title: "Sorry, again", bird: "duck", value: (p) => p.sorries, least: 2, why: (p) => `Said sorry in ${many(p.sorries, "message")}.` },
    { title: "Gets the laughs", bird: "peacock", value: (p) => gotLaughs(p.who), least: 2, why: (p) => `Made someone laugh ${times(gotLaughs(p.who))}.` },
    { title: "Best audience", bird: "robin", value: (p) => p.laughs, least: 3, why: (p) => `Laughed in ${many(p.laughs, "message")}.` },
    { title: "Official photographer", bird: "flamingo", value: (p) => p.photos, least: 3, why: (p) => `Sent ${many(p.photos, "photo or video", "photos and videos")}.` },
    { title: "The essayist", bird: "heron", value: (p) => p.words / p.messages, least: 6, why: (p) => `About ${Math.round(p.words / p.messages)} words a message.` },
    { title: "Broken record", bird: "cuckoo", value: (p) => p.repeats[0]?.[1] ?? 0, least: 4, why: (p) => `Has sent “${p.repeats[0][0]}” ${times(p.repeats[0][1])}.` },
  ];
  /** For whoever is never first at anything. */
  const quiet: Award = { title: "Never wasted a word", bird: "swan", value: () => 0, least: 0, why: (p) => `${many(p.messages, "message")} in ${many(stats.daysSpanned, "day")}.` };
  const runnerUp: Award = { ...quiet, title: "Runner-up, several times" };
  const consolation = (p: PersonStats) => card(p, p.share < 0.5 / ranked.length ? quiet : runnerUp);
  const card = (p: PersonStats, { bird, title, why }: Award) => `[[card | ${people[p.who].name} | ${bird} | ${title} | ${why(p)}]]`;

  return {
    chat,
    stats,
    me,
    other,
    ranked,
    quote,
    anyLove: saying(chat, "love").length > 0,
    find: (called: string | undefined) => people.find((p) => p.name === called)?.id ?? null,

    /** What to investigate when it was left open. */
    mystery: () => (stats.thirds && stats.thirds[2].perDay < stats.thirds[0].perDay * 0.6 ? CASES.chat : other === null ? CASES.silent : CASES.charge),

    talking(): string[] {
      const [a, b] = ranked;
      if (!b) return [];
      return [
        "## Who does the talking",
        ranked.length === 2 && Math.abs(a.share - 0.5) < 0.04
          ? `It's close to even: ${percent(a.share)} ${name(a.who)}, ${percent(b.share)} ${name(b.who)}. Chats are almost never this fair.`
          : `${Name(a.who)} ${does(a.who, "send", "sends")} ${percent(a.share)} of the messages. ${Name(b.who)} ${does(b.who, "are", "is")} next with ${percent(b.share)}.`,
        "[[chart | balance]]",
      ];
    },

    first(): string[] {
      const starter = top((p) => p.started);
      const [slow, quick] = ranked.filter((p) => p.replyMinutes !== null).sort((a, b) => b.replyMinutes! - a.replyMinutes!);
      return [
        "## Who writes first",
        `There are ${thousands(stats.conversations)} separate conversations in here. ${Name(starter.who)} started ${thousands(starter.started)} of them.`,
        ...(slow && quick
          ? [
              `When someone else starts, ${name(slow.who)} usually ${does(slow.who, "take", "takes")} ${duration(slow.replyMinutes!)} to answer. ${Name(quick.who)} ${does(quick.who, "take", "takes")} ${duration(quick.replyMinutes!)}.`,
            ]
          : []),
        "[[chart | starters]]",
        ...(slow && quick ? ["[[chart | replies]]"] : []),
      ];
    },

    when(): string[] {
      const night = top((p) => p.nights);
      return [
        "## When it happens",
        `The busiest day was ${longDate(stats.busiest.day)}, with ${many(stats.busiest.count, "message")}.${night.nights > 4 ? ` Between midnight and five in the morning, the one still typing is ${name(night.who)}: ${many(night.nights, "message")}.` : ""}`,
        "[[chart | clock]]",
        ...(stats.timeline.buckets.length >= 3 ? ["[[chart | timeline]]"] : []),
      ];
    },

    silence(): string[] {
      const { silence } = stats;
      if (!silence || silence.days < 3) return [];
      return [
        "## The longest silence",
        `${silence.days} days, from ${shortDate(silence.from)} to ${shortDate(silence.to)}. ${Name(silence.brokenBy)} broke it.`,
        quote(silence.id - 1, silence.id),
      ];
    },

    habits(): string[] {
      const lines = ranked.slice(0, 8).flatMap((p) => {
        const bits = habitsOf(p).slice(0, 2);
        return bits.length ? [`${Name(p.who)} ${bits.join(" and ")}.`] : [];
      });
      return ["## Habits", ...(lines.length ? [lines.join(" ")] : [])];
    },

    places(): string[] {
      const silent = stats.silence?.id;
      const moments = findMoments(chat, stats, 6).filter((m) => m.from !== silent && m.from + 1 !== silent);
      return ["## A few places worth reading again", ...(moments.length > 1 ? moments.slice(0, 5).map((m) => quote(m.from, m.to, m.note)) : [])];
    },

    eras(): string[] {
      const out = ["## The beginning, the middle and lately"];
      if (stats.thirds) {
        const [a, , c] = stats.thirds;
        const pace = c.perDay > a.perDay * 1.25 ? "It has picked up" : c.perDay < a.perDay * 0.8 ? "It has thinned out" : "The pace has hardly moved";
        out.push(`${pace}: ${a.perDay.toFixed(1)} messages a day at the beginning, ${c.perDay.toFixed(1)} lately.`);
        const shift = (p: PersonStats) => c.shares[p.who] - a.shares[p.who];
        const moved = top((p) => Math.abs(shift(p)));
        if (Math.abs(shift(moved)) >= 0.05) {
          out.push(`${Name(moved.who)} went from writing ${percent(a.shares[moved.who])} of it to writing ${percent(c.shares[moved.who])}.`);
        }
      } else out.push("The chat is too short to cut in three and compare the pieces.");
      if (stats.timeline.buckets.length >= 3) out.push("[[chart | timeline]]");
      if (stats.thirds && other !== null) out.push("[[chart | starters]]");
      return out;
    },

    ends(): string[] {
      const start = messages.findIndex((m) => m.kind === "text");
      return ["## Its two ends", quote(start, start + 3, "How it began"), quote(messages.length - 4, messages.length - 1, "The latest")];
    },

    last(): string[] {
      const { who } = messages[messages.length - 1];
      return ["## Where it stands", `The last message is from ${longDate(stats.to)}, and ${name(who)} wrote it.`, quote(messages.length - 4, messages.length - 1)];
    },

    scale(): string[] {
      if (other === null) return [];
      const [you, them] = [stats.people[me], stats.people[other]];
      const things: [string, (p: PersonStats) => number][] = [
        ["writes more messages", (p) => p.messages],
        ["writes more words", (p) => p.words],
        ["starts more conversations", (p) => p.started],
        ["asks more questions", (p) => p.questions],
        ["writes again when nobody answers", (p) => p.chased],
        ["says sorry more", (p) => p.sorries],
        ["laughs more", (p) => p.laughs],
        ["sends more photos", (p) => p.photos],
      ];
      const leaning = (more: PersonStats, less: PersonStats) =>
        things.filter(([, value]) => value(more) > value(less) * 1.15 && value(more) - value(less) > 1).map(([what]) => what);
      const [yours, theirs] = [leaning(you, them), leaning(them, you)];
      const level = things.length - yours.length - theirs.length;
      return [
        "## Eight things that can be counted",
        `${yours.length} lean your way, ${theirs.length} lean the other way, and ${level} ${level === 1 ? "is" : "are"} about level.`,
        ...(yours.length ? [`You ${listed(yours.map(toYou))}.`] : []),
        ...(theirs.length ? [`${people[other].name} ${listed(theirs)}.`] : []),
      ];
    },

    sorries(most: number): string[] {
      const ids = saying(chat, "sorry");
      if (!ids.length) return ["## Nobody says it", "There isn't a sorry in here that a count can recognise. That can mean nobody argues, or that nobody says it."];
      return ["## Who says sorry", `It's in ${many(ids.length, "message")}${by(ids)}.`, ...spread(apart(ids, 3), most).map((id) => quote(id - 1, id + 1))];
    },

    waiting(most = 4, who?: number): string[] {
      const ids = hanging(chat).filter((id) => who === undefined || messages[id].who === who);
      if (!ids.length) return [];
      const [[asker, asked]] = whose(ids);
      // The longer questions are the ones that meant something.
      const telling = [...ids].sort((a, b) => countWords(messages[b].text) - countWords(messages[a].text)).slice(0, most).sort((a, b) => a - b);
      return [
        who === undefined ? "## Questions left hanging" : isMe(who) ? "## What you asked and didn't hear back about" : `## What ${name(who)} asked and didn't hear back about`,
        who === undefined
          ? `${many(ids.length, "question")} had no answer when the conversation ended. ${Name(asker)} asked ${asked < ids.length ? `${asked} of them` : asked === 1 ? "it" : "all of them"}. ${telling.length === 1 ? "Here it is" : "Here are some"}, with whatever came next.`
          : `${capital(times(ids.length))}, by this count. Whatever came next is shown too.`,
        ...telling.map((id) => quote(id, id + 1)),
      ];
    },

    deleted(): string[] {
      const gone = messages.flatMap((m, i) => (m.kind === "deleted" ? [i] : []));
      if (!gone.length) return [];
      return ["## Taken back", `${many(gone.length, "message")} ${gone.length === 1 ? "was" : "were"} deleted${by(gone)}. Only the person who sent ${gone.length === 1 ? "it" : "them"} knows for certain what it said.`];
    },

    loves(): string[] {
      const ids = saying(chat, "love");
      if (!ids.length) {
        return ["## The words themselves", `Nobody has written "love you", or anything a count would recognise. That says less than it seems to. Plenty of people say it with a lift to the airport.`];
      }
      const [first, last] = [ids[0], ids[ids.length - 1]];
      return [
        "## The words themselves",
        `"Love you", or something close to it, is in ${many(ids.length, "message")}${by(ids)}.`,
        quote(first - 1, first + 1, "The first time"),
        ...(last - first > 2 ? [quote(last - 1, last + 1, "The latest")] : []),
      ];
    },

    small(): string[] {
      const lines = ranked.slice(0, 6).flatMap((p) => {
        const hearts = sum(p.emojis.filter(([e]) => HEARTS.test(e)).map(([, n]) => n));
        const bits = [
          hearts > 0 && many(hearts, "heart"),
          p.photos > 0 && many(p.photos, "photo or video", "photos and videos"),
          p.voice > 0 && many(p.voice, "voice note"),
          p.questions > 0 && many(p.questions, "question"),
        ].filter((b) => b !== false);
        return bits.length ? [`${Name(p.who)}: ${listed(bits)}.`] : [];
      });
      return ["## Smaller things, which also count", ...(lines.length ? [lines.join(" ")] : [])];
    },

    laughs(most: number, who?: number): string[] {
      const best = jokes.filter((j) => who === undefined || messages[j.id].who === who).slice(0, most);
      return [
        who === undefined ? "## What got a laugh" : isMe(who) ? "## When you were funny" : `## When ${name(who)} was funny`,
        ...best.sort((a, b) => a.id - b.id).map((j) => quote(j.id - 1, j.id + 1)),
      ];
    },

    pairs(): string[] {
      if (other !== null) return [];
      const [closest, ...rest] = pairsIn(chat).slice(0, 6);
      if (!rest.length) return [];
      // "Rosa and you", never "you and Rosa".
      const both = ({ a, b }: { a: number; b: number }) => listed([a, b].sort((x, y) => Number(isMe(x)) - Number(isMe(y))).map(name));
      return [
        "## Who writes straight after whom",
        `${capital(both(closest))}, more than anyone: ${times(closest.turns)}.`,
        `Then ${listed(rest.map((p) => `${both(p)} (${p.turns})`))}. Following someone isn't the same as being close to them, but it's where to look.`,
      ];
    },

    regular(): string[] {
      const nights = sum(ranked.map((p) => p.nights));
      return [
        "## How often",
        `There are messages on ${thousands(stats.daysActive)} of the ${thousands(stats.daysSpanned)} days this covers. The longest run without a day off is ${many(stats.longestStreak, "day")}.${nights ? ` ${many(nights, "message")} ${nights === 1 ? "was" : "were"} sent between midnight and five in the morning.` : ""}`,
        "[[chart | clock]]",
      ];
    },

    portrait(who: number): string[] {
      const p = stats.people[who];
      if (!p.messages) return [];
      const They = does(who, "You", "They");
      const habits = habitsOf(p).filter((h) => !h.includes("sorry")).slice(0, 3);
      const did = [
        p.started > 0 && `started ${many(p.started, "conversation")}`,
        p.questions > 0 && `asked something in ${many(p.questions, "message")}`,
        p.laughs > 0 && `laughed in ${thousands(p.laughs)}`,
        p.sorries > 0 && `said sorry in ${thousands(p.sorries)}`,
      ].filter((d) => d !== false);
      return [
        "## The figures",
        `${Name(who)} wrote ${many(p.messages, "message")}, ${percent(p.share)} of the chat, at about ${many(Math.max(1, Math.round(p.words / p.messages)), "word")} each. ${They} write most around ${hourName(p.hours.indexOf(Math.max(...p.hours)))}.`,
        `${did.length ? `${They} ${listed(did)}.` : ""}${p.questions ? "" : ` ${They} never asked a question that a count would recognise.`}${p.replyMinutes === null ? "" : ` When the other one starts, ${They.toLowerCase()} usually take ${duration(p.replyMinutes)} to answer.`}`,
        ...(habits.length ? [`${They} also ${listed(habits.map((h) => (isMe(who) ? h : h.replace(/^has\b/, "have").replace(/^reaches\b/, "reach").replace(/^(lean|say)s\b/, "$1"))))}.`] : []),
      ];
    },

    longest(who: number): string[] {
      const { longest } = stats.people[who];
      if (!longest || longest.words < 15) return [];
      return [isMe(who) ? "## The most you ever said at once" : `## The most ${name(who)} ever said at once`, quote(longest.id, longest.id + 1, `${longest.words} words`)];
    },

    signs(who: number): string[] {
      if (isMe(who) || !stats.people[who].messages) return [];
      const [you, them] = [stats.people[me], stats.people[who]];
      const asks = them.questions / them.messages;
      const signs: [good: boolean, says: string][] = [
        [them.started / stats.conversations >= 0.9 / ranked.length, `starts ${thousands(them.started)} of the ${thousands(stats.conversations)} conversations`],
        [asks >= 0.12, them.questions ? `asks something in ${percent(asks)} of their messages` : "hasn't asked a single question"],
      ];
      if (laughedAtYou(who)) signs.push([true, `has laughed at something you wrote ${times(laughedAtYou(who))}`]);
      if (them.chased > 1) signs.push([true, `wrote again ${times(them.chased)} when nobody had answered`]);
      if (them.replyMinutes !== null && you.replyMinutes !== null) {
        signs.push([them.replyMinutes <= you.replyMinutes * 1.2, `usually takes ${duration(them.replyMinutes)} to answer, and you take ${duration(you.replyMinutes)}`]);
      }
      if (stats.thirds) {
        const opens = (era: Era) => era.started[who] / Math.max(1, sum(era.started));
        const drift = opens(stats.thirds[2]) - opens(stats.thirds[0]);
        if (Math.abs(drift) > 0.1) signs.push([drift > 0, `writes first ${drift > 0 ? "more" : "less"} than at the beginning`]);
      }
      const lines = (good: boolean) => signs.filter(([g]) => g === good).map(([, says]) => `- ${people[who].name} ${says}`).join("\n");
      return [
        `## ${people[who].name} and you`,
        ...(lines(true) ? ["Pointing to yes:", lines(true)] : []),
        ...(lines(false) ? ["Not pointing to yes:", lines(false)] : []),
      ];
    },

    /** Who one person follows most, and where that leaves the reader. */
    beside(who: number): string[] {
      if (other !== null) return this.first();
      const theirs = pairsIn(chat).filter((p) => p.a === who || p.b === who);
      const [closest] = theirs;
      if (!closest || isMe(who)) return [];
      const partner = closest.a === who ? closest.b : closest.a;
      const yours = theirs.find((p) => isMe(p.a) || isMe(p.b))?.turns ?? 0;
      return [
        `## ${people[who].name} and you`,
        isMe(partner)
          ? `Nobody else writes straight before or after ${people[who].name} as often as you do: ${times(closest.turns)}.`
          : `${people[who].name} writes straight before or after ${people[partner].name} more than anyone: ${times(closest.turns)}. With you it's ${times(yours)}.`,
        ...(laughedAtYou(who) ? [`${people[who].name} has laughed at something you wrote ${times(laughedAtYou(who))}.`] : []),
      ];
    },

    eachAndYou(): string[] {
      const pairs = pairsIn(chat);
      const lines = ranked
        .filter((p) => !isMe(p.who))
        .slice(0, 8)
        .map(({ who }) => {
          const turns = pairs.find((x) => (x.a === me && x.b === who) || (x.b === me && x.a === who))?.turns ?? 0;
          return `- ${people[who].name} wrote straight before or after you ${times(turns)}${laughedAtYou(who) ? ` and laughed at something of yours ${times(laughedAtYou(who))}` : ""}`;
        });
      return ["## Each of them and you", ...(lines.length ? [lines.join("\n")] : [])];
    },

    /** Everyone gets the thing they do most, compared with the others. No part is given twice. */
    parts(): string[] {
      const average = (a: Award) => sum(ranked.map(a.value)) / ranked.length;
      const edges = ranked.slice(0, 10).flatMap((p) =>
        awards
          .filter((a) => a.value(p) >= Math.max(a.least, average(a)))
          .map((a) => {
            const rest = ranked.filter((q) => q !== p).map(a.value);
            return { p, a, edge: a.value(p) / (sum(rest) / Math.max(1, rest.length) + a.least / 2) };
          }),
      );
      const [placed, given] = [new Set<PersonStats>(), new Set<Award>()];
      const cast = edges
        .sort((x, y) => y.edge - x.edge)
        .filter(({ p, a }) => {
          if (placed.has(p) || given.has(a)) return false;
          placed.add(p);
          given.add(a);
          return true;
        });
      return [
        "## The cast",
        ...(cast.length ? ["Each part goes to someone who does it more than the others."] : []),
        ...cast.map(({ p, a }) => card(p, a)),
        ...ranked.slice(0, 10).filter((p) => !placed.has(p)).map(consolation),
      ];
    },

    awards(): string[] {
      const most = other === null ? 2 : 4;
      const won = new Map<PersonStats, number>();
      const cards = awards.flatMap((a) => {
        const winner = top(a.value);
        const already = won.get(winner) ?? 0;
        if (a.value(winner) < a.least || already >= most) return [];
        won.set(winner, already + 1);
        return [card(winner, a)];
      });
      const without = ranked
        .slice(0, 10)
        .filter((p) => !won.has(p))
        .map(consolation);
      return ["## The winners", "Every one of these was decided by counting, so complaints go to whoever invented numbers.", ...cards, ...without];
    },

    quietest(): string[] {
      const { who, messages: wrote } = ranked[ranked.length - 1];
      const id = messages.findLastIndex((m) => m.who === who && m.kind === "text");
      return [
        "## The quietest",
        `${Name(who)}, with ${many(wrote, "message")} out of ${thousands(stats.total)}. A count can't tell who read the rest.`,
        ...(id >= 0 ? [quote(id - 1, id, `The last thing ${name(who)} wrote`)] : []),
      ];
    },

    deciding(): string[] {
      const [opens, closes] = [top((p) => p.started), top((p) => lastWord(p.who))];
      return [
        "## Who opens, and who closes",
        `${Name(opens.who)} started ${thousands(opens.started)} of the ${thousands(stats.conversations)} conversations. ${opens.who === closes.who ? `${does(closes.who, "You", "They")} also had the last word` : `${Name(closes.who)} had the last word`} in ${thousands(lastWord(closes.who))}.`,
        "[[chart | starters]]",
      ];
    },

    proposals(most: number): string[] {
      const ids = plans(chat);
      if (!ids.length) return [];
      return [
        "## Things somebody suggested",
        `${many(ids.length, "message")} ${ids.length === 1 ? "proposes" : "propose"} something${by(ids)}. This is what came straight after ${ids.length > most ? "some of them" : ids.length === 1 ? "it" : "them"}.`,
        ...spread(apart(ids, 3), most).map((id) => quote(id, id + 2)),
      ];
    },

    /** At what time of day the other one answers fastest. */
    timing(): string[] {
      if (other === null) return [];
      const waits = new Map<string, number[]>();
      for (const [start, end] of runs) {
        if (!isMe(messages[start].who)) continue;
        const reply = messages.slice(start, end).find((m) => !isMe(m.who));
        if (!reply) continue;
        const part = partOfDay(new Date(messages[start].at).getUTCHours());
        waits.set(part, [...(waits.get(part) ?? []), (reply.at - messages[start].at) / 60_000]);
      }
      const known = [...waits]
        .filter(([, list]) => list.length >= 3)
        .map(([part, list]) => ({ part, wait: middle(list) }))
        .sort((a, b) => a.wait - b.wait);
      const [best, worst] = [known[0], known[known.length - 1]];
      if (known.length < 2) return [];
      return ["## When to send it", `${people[other].name} answers fastest when you write ${best.part}: usually in ${duration(best.wait)}. Write ${worst.part} and it's more like ${duration(worst.wait)}.`];
    },

    /** Whether opening with a question gets a faster answer. */
    asking(): string[] {
      const [asked, told]: [number[], number[]] = [[], []];
      for (const [start, end] of runs) {
        if (!isMe(messages[start].who)) continue;
        const run = messages.slice(start, end);
        const next = run.findIndex((m) => !isMe(m.who));
        if (next < 0) continue;
        (run.slice(0, next).some((m) => /[?？؟]/.test(m.text)) ? asked : told).push((run[next].at - run[0].at) / 60_000);
      }
      if (asked.length < 3 || told.length < 3) return [];
      const [q, s] = [middle(asked), middle(told)];
      return [
        "## Ask, or tell?",
        `When you open with a question, the first answer usually takes ${duration(q)}. When you don't, it takes ${duration(s)}.${q < s * 0.8 ? " So ask something." : q > s * 1.25 ? " A question seems to give people pause." : ""}`,
      ];
    },

    busiest(): string[] {
      const first = messages.findIndex((m) => m.at >= stats.busiest.day && m.kind === "text");
      return ["## The busiest day", `${longDate(stats.busiest.day)}: ${many(stats.busiest.count, "message")}. It started like this.`, quote(first, first + 3)];
    },

    news(read: number | null): string[] {
      const added = read === null ? 0 : messages.length - read;
      const from = added > 0 ? read! : messages.findIndex((m) => m.at >= stats.to - 21 * DAY);
      if (from <= 0) return ["## Nothing to compare yet", "The whole chat is only a few weeks long, so there's no before to set against now."];
      const [before, after] = [messages.slice(0, from), messages.slice(from)];
      const pace = (list: typeof messages) => (list.length / Math.max(1, (list[list.length - 1].at - list[0].at) / DAY)).toFixed(1);
      const share = (list: typeof messages, { who }: PersonStats) => list.filter((m) => m.who === who).length / list.length;
      const moved = top((p) => Math.abs(share(after, p) - share(before, p)));
      return [
        added > 0 ? "## Since the last report" : "## The last three weeks",
        added > 0
          ? `${many(added, "message")} ${added === 1 ? "has" : "have"} come in, starting on ${shortDate(messages[from].at)}.`
          : `${read === null ? "There's no earlier report to compare with" : "Nothing has been added since the last report"}, so this sets the last three weeks of the chat (${many(after.length, "message")}) against everything before.`,
        ...(after.length >= 10
          ? [`That's ${pace(after)} a day, and it was ${pace(before)} before. ${Name(moved.who)} wrote ${percent(share(before, moved))} of the older messages and ${percent(share(after, moved))} of the new ones.`]
          : []),
        quote(from, from + 3, "Where it picks up"),
      ];
    },
  };
}

/** The reader in several chats, set side by side. */
function across(parts: Part[]): Plan {
  const rows = parts.map((p) => {
    const me = p.stats.people[p.chat.me];
    const wrote = Math.max(1, me.messages);
    return {
      ...p,
      me,
      even: 1 / p.chat.people.length,
      starts: me.started / Math.max(1, p.stats.conversations),
      words: me.words / wrote,
      in100: (n: number) => Math.round((n / wrote) * 100),
    };
  });
  type Row = (typeof rows)[number];
  /** The first and the last, when they are put in order. */
  const ends = (list: Row[], value: (r: Row) => number) => {
    const order = [...list].sort((a, b) => value(b) - value(a));
    return [order[0], order[order.length - 1]];
  };
  const talk = (r: Row) => r.me.share / r.even;
  const [loudest, quietest] = ends(rows, talk);
  const [keenest, slowest] = ends(rows, (r) => r.starts);
  const answered = rows.filter((r) => r.me.replyMinutes !== null);
  const [waits, gets] = answered.length > 1 ? ends(answered, (r) => r.me.replyMinutes!) : [];

  const traits: { bird: Species; title: string; value: (r: Row) => number; why: (r: Row) => string }[] = [
    { bird: "rooster", title: "You start it", value: (r) => r.starts, why: (r) => `You opened ${percent(r.starts)} of the conversations.` },
    { bird: "owl", title: "You're up late", value: (r) => r.in100(r.me.nights), why: (r) => `${r.in100(r.me.nights)} in every 100 of your messages were sent between midnight and five.` },
    { bird: "robin", title: "You laugh", value: (r) => r.in100(r.me.laughs), why: (r) => `${r.in100(r.me.laughs)} in every 100 of your messages have a laugh in them.` },
    { bird: "magpie", title: "You ask", value: (r) => r.in100(r.me.questions), why: (r) => `${r.in100(r.me.questions)} in every 100 of your messages ask something.` },
    { bird: "duck", title: "You say sorry", value: (r) => r.in100(r.me.sorries), why: (r) => `${r.in100(r.me.sorries)} in every 100 of your messages have a sorry in them.` },
    { bird: "heron", title: "You write at length", value: (r) => r.words, why: (r) => `About ${Math.round(r.words)} words a message.` },
    { bird: "parrot", title: "You do the talking", value: talk, why: (r) => `${percent(r.me.share)} of the messages are yours, where even would be ${percent(r.even)}.` },
  ];
  const taken = new Set<object>();
  const cards = rows.map((r) => {
    const edge = (t: (typeof traits)[number]) => t.value(r) / (sum(rows.map(t.value)) / rows.length + 0.01);
    const [best] = traits.filter((t) => !taken.has(t)).sort((a, b) => edge(b) - edge(a));
    taken.add(best);
    return `[[card | ${r.name} | ${best.bird} | ${best.title} | ${best.why(r)}]]`;
  });
  const quotes = rows.flatMap(({ chat, me, from }) => {
    const id = laughedAt(chat).find((j) => chat.messages[j.id].who === chat.me)?.id ?? me.longest?.id;
    return id === undefined ? [] : [`[[${from + id + 1}-${from + Math.min(chat.messages.length - 1, id + 1) + 1}]]`];
  });

  return {
    title: `${["Two", "Three", "Four", "Five"][rows.length - 2] ?? rows.length} chats and one of you`,
    dek: "The same person every time, set side by side.",
    sections: [
      [
        "## How much of each is you",
        `In ${loudest.name} you write ${percent(loudest.me.share)} of the messages, where an even share would be ${percent(loudest.even)}. In ${quietest.name} it's ${percent(quietest.me.share)}, and even would be ${percent(quietest.even)}.`,
        "[[chart | share]]",
      ],
      [
        "## Who hears from you first",
        `You start most often in ${keenest.name} (${percent(keenest.starts)} of the conversations), and least in ${slowest.name} (${percent(slowest.starts)}).`,
        "[[chart | first]]",
        ...(waits && gets ? [`${gets.name} gets your quickest answers, usually in ${duration(gets.me.replyMinutes!)}. ${waits.name} waits ${duration(waits.me.replyMinutes!)}.`, "[[chart | waits]]"] : []),
      ],
      ["## You, in each of them", ...quotes],
      ["## Who you are in each", ...cards],
    ],
  };
}
