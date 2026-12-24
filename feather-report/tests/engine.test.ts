import { describe, expect, it } from "vitest";
import { asText, assemble, curly, pieceOf, STRESSED } from "@/engine/markup";
import { gather } from "@/engine/material";
import { addMore, buildChat, likelySame, listPeople, mergePeople, splitPerson } from "@/engine/people";
import { transcript } from "@/engine/transcript";
import { facts } from "@/engine/facts";
import { DAY, duration, measure } from "@/engine/stats";
import type { Chat, MessageKind, ParsedChat } from "@/engine/types";
import { utc } from "./helpers";

type Line = [at: string, who: number, text: string, kind?: MessageKind];
const chatOf = (lines: Line[], names = ["Nora", "Eli"]): Chat => ({
  kind: "love",
  source: "whatsapp",
  title: "Eli",
  people: names.map((name, id) => ({ id, name, aliases: [name] })),
  me: 0,
  messages: lines.map(([at, who, text, kind = "text"]) => ({ at: utc(at), who, text, kind })),
});

describe("stats", () => {
  const chat = chatOf([
    ["2026-01-05T09:00", 0, "morning! are you up?"],
    ["2026-01-05T09:10", 1, "sorry, yes 😂😂"],
    ["2026-01-05T09:11", 1, "", "photo"],
    ["2026-01-05T21:00", 0, "love you"],
    ["2026-01-05T22:30", 0, "hello?"],
    ["2026-01-06T02:00", 1, "asleep"],
    ["2026-01-12T10:00", 1, "back"],
  ]);
  const s = measure(chat);
  const [nora, eli] = s.people;

  it("counts who did what", () => {
    expect(nora).toMatchObject({ messages: 3, questions: 2, loves: 1, chased: 1, started: 2, answered: 0, nights: 0 });
    expect(eli).toMatchObject({ messages: 4, sorries: 1, laughs: 1, photos: 1, started: 1, answered: 2, nights: 1 });
    expect(eli.emojis).toEqual([["😂", 2]]);
    expect(nora.share + eli.share).toBeCloseTo(1);
  });
  it("finds the longest silence and who broke it", () => {
    expect(s.silence).toMatchObject({ days: 6, brokenBy: 1, id: 6 });
  });
  it("covers every week, including the empty ones", () => {
    expect(s.timeline.unit).toBe("week");
    expect(s.timeline.buckets.map((b) => b.counts)).toEqual([
      [3, 3],
      [0, 1],
    ]);
    expect(s.weekdays).toEqual([6, 1, 0, 0, 0, 0, 0]);
  });
  it("measures replies from the first message left waiting", () => {
    const lines: Line[] = [];
    for (let d = 1; d <= 6; d++) {
      lines.push([`2026-01-0${d}T10:00`, 0, "hi"], [`2026-01-0${d}T10:20`, 0, "hi??"], [`2026-01-0${d}T10:30`, 1, "hey"]);
    }
    expect(measure(chatOf(lines)).people[1].replyMinutes).toBe(30);
  });
  it("counts a late answer as an answer, not as a new conversation", () => {
    const late = measure(
      chatOf([
        ["2026-01-05T11:00", 0, "porto in june?"],
        ["2026-01-05T21:00", 0, "??"],
        ["2026-01-06T20:00", 1, "yes!"],
        ["2026-01-07T09:00", 1, "morning"],
        ["2026-01-11T09:00", 1, "hello?"],
      ]),
    );
    expect(late.conversations).toBe(3);
    expect(late.people[0]).toMatchObject({ started: 1, chased: 1 });
    expect(late.people[1]).toMatchObject({ started: 2, answered: 1, chased: 0 });
  });
  it("finds the words one person leans on", () => {
    const lines: Line[] = Array.from({ length: 60 }, (_, i) => [
      `2026-01-05T10:${String(i).padStart(2, "0")}`,
      i % 2,
      i % 2 ? "basically it was fine" : "we should book a table",
    ]);
    const words = measure(chatOf(lines)).people[1].favourites.map(([w]) => w);
    expect(words).toContain("basically");
    expect(words).not.toContain("table");
  });
  it("compares the beginning, the middle and lately", () => {
    const lines: Line[] = [];
    for (let d = 0; d < 90; d++) {
      const day = new Date(utc("2026-01-01T10:00") + d * DAY).toISOString().slice(0, 10);
      lines.push([`${day}T10:00`, d < 30 ? 1 : 0, "a"], [`${day}T10:0${d < 30 ? 2 : 9}`, d < 30 ? 0 : 1, "b"]);
    }
    const [first, , last] = measure(chatOf(lines)).thirds!;
    expect(first.started).toEqual([0, 30]);
    expect(last.started[0]).toBeGreaterThanOrEqual(30);
    expect(last.replyMinutes[1]).toBe(9);
  });
  it("writes facts that name people", () => {
    const text = facts(chat, s).join("\n");
    expect(text).toContain("7 messages from 5 Jan 2026 to 12 Jan 2026");
    expect(text).toContain("Longest silence: 6 days, 6 Jan 2026 to 12 Jan 2026. Eli broke it with #7.");
  });
  it("says how long in words", () => {
    expect([0.4, 7, 192, 60 * 14, 60 * 50].map(duration)).toEqual(["under a minute", "7 min", "3 h 12 min", "14 h", "2 days"]);
  });
});

describe("transcripts", () => {
  const small = chatOf([
    ["2026-01-05T09:00", 0, "hello"],
    ["2026-01-05T09:01", 1, "two\nlines"],
    ["2026-01-05T09:20", 1, "", "voice"],
    ["2026-01-06T07:00", 0, "long ".repeat(3000).trim()],
    ["2026-01-06T07:01", 1, "ok"],
  ]);
  it("have every message in them, whole, with a number", () => {
    expect(transcript(small)).toBe(
      `== Mon 5 Jan 2026\n#1 09:00 Nora: hello\n#2 Eli: two / lines\n#3 09:20 Eli: [voice note]\n== Tue 6 Jan 2026\n#4 07:00 Nora: ${"long ".repeat(3000).trim()}\n#5 Eli: ok\n`,
    );
  });
  it("show where something else lies between, and go on counting from the chat before", () => {
    expect(transcript(small, [[1, 2], [4, 5]], 100)).toBe("[…]\n== Mon 5 Jan 2026\n#102 09:01 Eli: two / lines\n[…]\n== Tue 6 Jan 2026\n#105 07:01 Eli: ok\n");
    expect(transcript(small, [])).toBe("[…]\n");
  });
  it("show what the app wrote, and what the export has no words for", () => {
    const chat = chatOf([
      ["2026-01-05T09:00", 0, "that's it"],
      ["2026-01-09T10:00", 1, "", "empty"],
    ]);
    chat.messages[0].notices = [
      [utc("2026-01-05T09:01"), "You blocked this person"],
      [utc("2026-01-07T08:00"), "Nora changed the group name\nto Quiz"],
    ];
    expect(transcript(chat)).toBe(
      "== Mon 5 Jan 2026\n#1 09:00 Nora: that's it\n-- 09:01 You blocked this person\n-- 7 Jan 2026 08:00 Nora changed the group name / to Quiz\n== Fri 9 Jan 2026\n#2 10:00 Eli: [empty in the export]\n",
    );
    expect(facts(chat, measure(chat)).join("\n")).toMatch(/Eli: 1 messages .*; 1 that are empty in the export \(a call/);
  });
});

describe("people", () => {
  const parsed: ParsedChat = {
    source: "whatsapp",
    title: "Quiz",
    messages: [
      { at: 1, from: "Sam", text: "a", kind: "text" },
      { at: 2, from: "+44 7700 900123", text: "b", kind: "text" },
      { at: 3, from: "Sam Okafor", text: "c", kind: "text" },
      { at: 4, from: "Ines", text: "d", kind: "text" },
      { at: 5, from: "Ines", text: "e", kind: "text" },
    ],
  };
  it("spots likely duplicates, merges them and can undo it", () => {
    const people = listPeople(parsed);
    const pairs = likelySame(people, parsed).map(([a, b]) => [a.name, b.name].sort());
    expect(pairs).toContainEqual(["Sam", "Sam Okafor"]);
    const sam = people.find((p) => p.name === "Sam")!;
    const okafor = people.find((p) => p.name === "Sam Okafor")!;
    const merged = mergePeople(people, sam, okafor);
    expect(merged).toHaveLength(3);
    const both = merged.find((p) => p.name === "Sam")!;
    expect(both.messages).toBe(2);
    expect(splitPerson(merged, both, parsed)).toHaveLength(4);
    const chat = buildChat(parsed, merged, both, "friend");
    expect(chat.people[chat.me].name).toBe("Sam");
    expect(chat.messages.filter((m) => m.who === chat.me)).toHaveLength(2);
  });
  it("adds newer messages without repeating old ones", () => {
    const people = listPeople(parsed);
    const chat = buildChat(parsed, people, people[0], "group");
    const again = addMore(chat, {
      ...parsed,
      messages: [...parsed.messages, { at: 9, from: "Dev", text: "hi", kind: "text" }, { at: 10, from: "Sam", text: "new", kind: "text" }],
    })!;
    expect(again.added).toBe(2);
    expect(again.strangers).toEqual(["Dev"]);
    expect(again.chat.messages.at(-1)).toMatchObject({ text: "new", who: chat.people.find((p) => p.name === "Sam")!.id });
  });
});

describe("printed quotes", () => {
  it("turn the right way round", () => {
    expect(curly(`She said "fine" and it wasn't.`)).toBe("She said “fine” and it wasn’t.");
    expect(curly(`"We should", a word`)).toBe("“We should”, a word");
    expect(curly(`He wrote *"ok"* ("ok"!)`)).toBe("He wrote *“ok”* (“ok”!)");
    expect(curly(`'It's ok,' says Ines, class of '09s, rock 'n' roll`)).toBe("‘It’s ok,’ says Ines, class of ’09s, rock ’n’ roll");
    expect(curly("“done” already, l'été")).toBe("“done” already, l’été");
  });

  it("change what the writer wrote and never the messages", () => {
    const chat = chatOf([["2026-01-05T09:00", 0, `it's "fine"`], ["2026-01-05T09:10", 1, "ok"]]);
    const doc = assemble(`TITLE: It's "fine"\n\n[[1 | It wasn't]]`, gather([chat]));
    expect(doc.title).toBe("It’s “fine”");
    expect(doc.blocks[0]).toMatchObject({ messages: [{ text: `it's "fine"` }], caption: "It wasn’t" });
  });
});

describe("report markup", () => {
  const chat = chatOf([
    ["2026-01-05T09:00", 0, "morning"],
    ["2026-01-05T09:10", 1, "hey"],
    ["2026-01-05T09:11", 1, "you ok"],
  ]);
  const source = { ...gather([chat]), facts: ["Eli usually answers in 3 h 12 min. 12,345 words."] };
  const raw = `TITLE: The one about breakfast
DEK: Two people, one kettle.

## You ask, Eli arrives

He is *not* late.
**He is always late.** You have never *once* been early.

[[1-2 | the morning in question]]
[[2, 9999 | half of this exists]]
[[4000 | none of this exists]]
[[stat | 3 h 12 | before he answers]]
[[stat | 12.345 | words, in another country's notation]]
[[stat | 99% | made up]]
[[chart | balance]]
[[chart | nonsense]]
[[card | Eli | duck | Mr Later | It all runs off him.]]
[[card | Bob | duck | Nobody | Not in the chat.]]
[[card | Nora | dragon | Someone | Not a bird.]]
- **Buy one.** This week.
- **Then buy another.**

[[draft | I'm "up" already | come down?]]
[[verdict | Buy a second kettle.]]

NEXT: Who does the washing up?
**NEXT:** Is Eli all right?`;
  const doc = assemble(raw, source);

  it("reads every mark", () => {
    expect(doc.title).toBe("The one about breakfast");
    expect(doc.dek).toBe("Two people, one kettle.");
    expect(doc.blocks.map((b) => b.type)).toEqual([
      "heading",
      "text",
      "exhibit",
      "exhibit",
      "stat",
      "stat",
      "chart",
      "card",
      "list",
      "draft",
      "verdict",
    ]);
    expect(doc.next).toEqual(["Who does the washing up?", "Is Eli all right?"]);
    expect(doc.people[1].bird).toBe("duck");
  });
  it("leaves a draft exactly as it was written, ready to be sent", () => {
    expect(doc.blocks.find((b) => b.type === "draft")).toEqual({ type: "draft", text: `I'm "up" already | come down?` });
  });
  it("quotes real messages only", () => {
    const quotes = doc.blocks.flatMap((b) => (b.type === "exhibit" ? [b.messages.map((m) => m.text)] : []));
    expect(quotes).toEqual([["morning", "hey"], ["hey"]]);
  });
  it("never shows half a mark while the text is arriving", () => {
    for (let i = 1; i <= raw.length; i++) {
      const partial = assemble(raw.slice(0, i), source, false);
      const shown = [partial.title, partial.dek, ...partial.blocks.map((b) => ("text" in b ? b.text : ""))];
      expect(shown.join("\n")).not.toMatch(/\[|\]|#|NEXT|TITLE|DEK/);
      // Stars turn into bold and italics, so none of them may be left once the pairs are gone.
      for (const text of shown) expect(text.replace(STRESSED, "")).not.toContain("*");
    }
  });
  it("shows only the piece of a message that was picked out", () => {
    const long = chatOf([
      ["2026-01-05T09:00", 0, "I'm not cross.\nI used to ask you everything... now I don't. It’s a shame"],
      ["2026-01-05T09:10", 1, "ok | fine"],
    ]);
    const said = (mark: string) =>
      assemble(`TITLE: x\n\n${mark}`, gather([long])).blocks.flatMap((b) => (b.type === "exhibit" ? [...b.messages.map((m) => m.text), b.caption] : []));
    expect(said(`[[1 "I used to ask you everything" | once]]`)).toEqual(["…I used to ask you everything... …", "once"]);
    // Whichever quotes, capitals and spaces the writer uses. Line breaks reach them as slashes.
    expect(said(`[[#1 “i’m not cross. / I used to  ask you everything”]]`)).toEqual(["I'm not cross.\nI used to ask you everything... …", ""]);
    // Dots for what is skipped, and a full stop that isn't there.
    expect(said(`[[1 "I'm not cross … It's a shame."]]`)).toEqual(["I'm not cross. … It’s a shame", ""]);
    expect(said(`[[1 "I" | not the one in "everything"]]`)).toEqual(["I…", "not the one in “everything”"]);
    expect(said(`[[2 "ok"]]`)).toEqual(["ok…", ""]);
    // Words that nobody sent are never shown, and neither is a piece of several messages.
    expect(said(`[[1 "I hate you"]]`)).toEqual([long.messages[0].text, ""]);
    expect(said(`[[1-2 "ok"]]`)).toEqual([long.messages[0].text, "ok | fine", ""]);
    expect(said(`[[7 "ok"]]`)).toEqual([]);
  });
  it("finds the piece in a language without spaces", () => {
    expect(pieceOf("今日は何を食べようかな", "何を食べ")).toBe("…何を食べ…");
    expect(pieceOf("오늘 저녁에 뭐 먹을까", "뭐 먹을까")).toBe("…뭐 먹을까");
  });
  it("copies out as plain text", () => {
    const text = asText(doc, "Written by Frank");
    expect(text).toContain("YOU ASK, ELI ARRIVES");
    expect(text).toContain("  Nora: morning");
    expect(text).toContain("• Buy one.");
    expect(text).not.toContain("*");
  });
});
