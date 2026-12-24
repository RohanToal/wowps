import { describe, expect, it } from "vitest";
import { facts } from "@/engine/facts";
import { join, joinUp, mix } from "@/engine/join";
import { openExport } from "@/engine/parse";
import { findMoments } from "@/engine/moments";
import { addMore, buildChat, grow, listPeople, mergePeople } from "@/engine/people";
import { measure } from "@/engine/stats";
import { transcript } from "@/engine/transcript";
import type { Cut, ParsedChat, RawMessage } from "@/engine/types";
import { pack, packMore, unpack, unpackMore } from "@/engine/wire";
import { longChat, zip } from "./helpers";

/** Several exports of one chat, and what comes out when they're put together. */

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** A chat in which people say things they say only once, as people do. */
function chatter(count: number, names = ["Nora", "Eli"], seed = 1): RawMessage[] {
  const { messages, people } = longChat(count, seed);
  return messages.map((m, i) => ({
    at: m.at,
    from: names[people.length > names.length ? 0 : m.who % names.length],
    kind: m.kind,
    text: m.kind === "text" && i % 3 === 0 ? `${m.text} and that was number ${seed}/${i}` : m.text,
  }));
}
const chat = (messages: RawMessage[], changes: Partial<ParsedChat> = {}): ParsedChat => ({ source: "whatsapp", title: "Eli", messages, ...changes });
const all = chatter(6000);
const texts = (c: ParsedChat | null) => c!.messages.map((m) => `${m.from}: ${m.kind} ${m.text}`);
/** What Android writes: no seconds. */
const toTheMinute = (messages: RawMessage[]) => messages.map((m) => ({ ...m, at: Math.floor(m.at / 60_000) * 60_000 }));

describe("two exports of the same chat", () => {
  it("make up the whole of it, without a message too many or too few", () => {
    const joined = join(chat(all.slice(2500)), chat(all.slice(0, 4000)));
    expect(joined!.messages).toEqual(all);
    expect(joined!.holes).toBeUndefined();
    // The other way round as well, and a third time with the same file.
    expect(join(chat(all.slice(0, 4000)), chat(all.slice(2500)))!.messages).toEqual(all);
    expect(join(joined!, chat(all.slice(100, 3000)))!.messages).toEqual(all);
  });

  it("do so when only one of them has seconds", () => {
    expect(texts(join(chat(all.slice(2500)), chat(toTheMinute(all.slice(0, 4000)))))).toEqual(texts(chat(all)));
    expect(texts(join(chat(toTheMinute(all.slice(0, 4000))), chat(all.slice(2500))))).toEqual(texts(chat(all)));
  });

  it("do so when one was cut off in the middle of a minute", () => {
    const burst = Array.from({ length: 40 }, (_, i): RawMessage => ({ at: Date.UTC(2026, 0, 5, 14, 6), from: i % 2 ? "Eli" : "Nora", kind: "text", text: i % 5 ? `number ${i}` : "ok" }));
    const [older, newer] = [chat(burst.slice(0, 17)), chat(burst.slice(17))];
    const joined = joinUp([older, newer]);
    expect(joined).toHaveLength(1);
    // One "ok" more or less in the same minute can't be told apart.
    expect(joined[0].messages.length).toBeGreaterThanOrEqual(40 - 4);
    expect(new Set(texts(joined[0]))).toEqual(new Set(texts(chat(burst))));
  });

  it("agree on who is who, even when someone was saved under another name back then", () => {
    const older = all.slice(0, 4000).map((m) => (m.from === "Eli" ? { ...m, from: "Eli Tinder" } : m));
    expect(join(chat(all.slice(2500)), chat(older, { title: "Eli Tinder" }))!.messages).toEqual(all);
    // From the other phone, both names are different.
    const theirs = all.slice(0, 4000).map((m) => ({ ...m, from: m.from === "Eli" ? "Elias" : "Nora ❤️" }));
    expect(join(chat(all.slice(2500)), chat(theirs, { title: "Nora ❤️" }))!.messages).toEqual(all);
  });

  it("agree on what time it was, even when the phone was somewhere else by then", () => {
    const elsewhere = all.slice(0, 4000).map((m) => ({ ...m, at: m.at - 6 * HOUR }));
    expect(join(chat(all.slice(2500)), chat(elsewhere))!.messages).toEqual(all);
    const joined = join(chat(elsewhere), chat(all.slice(2500)));
    expect(joined!.messages.map((m) => m.at)).toEqual(all.map((m) => m.at - 6 * HOUR));
  });

  it("keep what was edited or deleted since as the newer one has it", () => {
    const newer = all.slice(2500).map((m, i) => (i % 50 === 9 ? { ...m, kind: "deleted" as const, text: "" } : m));
    const joined = join(chat(newer), chat(all.slice(0, 4000)))!;
    expect(joined.messages).toHaveLength(6000);
    expect(joined.messages.slice(2500)).toEqual(newer);
  });
});

describe("different chats", () => {
  it("stay apart", () => {
    const other = chatter(3000, ["Nora", "Sam"], 2);
    expect(join(chat(all), chat(other, { title: "Sam" }))).toBeNull();
    // Two people called Eli, texting in the same months.
    const namesake = chatter(6000, ["Nora", "Eli"], 1).map((m, i) => ({ ...m, text: m.text && `something else entirely ${i}` }));
    expect(join(chat(all), chat(namesake))).toBeNull();
    expect(join(chat(all), chat(all.slice(0, 100), { source: "telegram" }))).toBeNull();
    expect(joinUp([chat(all.slice(0, 4000)), chat(other, { title: "Sam" }), chat(all.slice(2500))]).map((c) => c.messages.length).sort()).toEqual([3000, 6000]);
  });

  it("can be put together by hand, when it's one person with two numbers", () => {
    const [phone, email] = [all.filter((_, i) => i % 4), all.filter((_, i) => i % 4 === 0).map((m) => (m.from === "Eli" ? { ...m, from: "eli@example.com" } : m))];
    const joined = mix(chat(phone), chat(email));
    expect(joined.messages.map((m) => m.text)).toEqual(all.map((m) => m.text));
  });
});

describe("a stretch that neither export has", () => {
  const [older, newer] = [chat(all.slice(0, 1500)), chat(all.slice(3000))];
  const [from, to] = [all[1499].at, all[3000].at];

  it("is remembered, and is not taken for a silence", () => {
    expect(to - from).toBeGreaterThan(20 * DAY);
    const [joined] = joinUp([older, newer]);
    expect(joined.messages).toHaveLength(4500);
    expect(joined.holes).toEqual([[from, to]]);

    const people = listPeople(joined);
    const built = buildChat(joined, people, people[0], "love");
    const stats = measure(built);
    expect(stats.silence!.to - stats.silence!.from).toBeLessThan(6 * DAY);
    expect(facts(built, stats).join("\n")).toMatch(/There are messages missing between .+ and .+\. That was no silence/);
    expect(transcript(built)).toMatch(/\n#1500 .+\n\[messages are missing here\]\n== .+\n#1501 /);
    expect(transcript(built).match(/are missing here/g)).toHaveLength(1);
  });

  it("is filled in, wholly or partly, by an export that covers it", () => {
    const [joined] = joinUp([older, newer]);
    const whole = join(joined, chat(all.slice(1000, 3500)))!;
    expect(whole.messages).toEqual(all);
    expect(whole.holes).toBeUndefined();
    const partly = join(joined, chat(all.slice(2000, 2300)))!;
    expect(partly.messages).toHaveLength(4800);
    expect(partly.holes).toEqual([[from, all[2000].at], [all[2299].at, to]]);
  });
});

describe("adding to a chat that is already here", () => {
  const people = listPeople(chat(all));
  const [nora, eli] = ["Nora", "Eli"].map((n) => people.find((p) => p.name === n)!);
  // On the way in, they fixed a name.
  const renamed = { ...eli, name: "Elias" };
  const saved = (from: number, to: number) => buildChat(chat(all.slice(from, to)), [nora, renamed], nora, "love");

  it("works at both ends, and keeps the names they gave", () => {
    const grown = addMore(saved(2000, 4000), chat(all))!;
    expect(grown).toMatchObject({ added: 4000, strangers: [] });
    expect(grown.chat).toEqual(saved(0, 6000));
    expect(addMore(grown.chat, chat(all.slice(10, 200)))).toMatchObject({ added: 0 });
  });

  it("takes in whoever has joined since, and nobody from another chat", () => {
    const later = [...all, { at: all[5999].at + HOUR, from: "Dev", text: "hello, new here", kind: "text" as const }];
    const grown = addMore(saved(0, 6000), chat(later))!;
    expect(grown).toMatchObject({ added: 1, strangers: ["Dev"] });
    expect(grown.chat.people.map((p) => p.name)).toEqual(["Nora", "Elias", "Dev"]);
    expect(addMore(saved(0, 6000), chat(chatter(3000, ["Nora", "Sam"], 2), { title: "Sam" }))).toBeNull();
  });
});

describe("adding to a chat before it is sent", () => {
  const start = chat(all.slice(2500));
  const names = (people: { name: string; aliases: string[]; messages: number }[]) => people.map((p) => [p.name, p.aliases.join("+"), p.messages]);
  const count = (messages: RawMessage[], ...from: string[]) => messages.filter((m) => from.includes(m.from)).length;

  it("keeps the names they have been given, and counts again", () => {
    const people = listPeople(start).map((p) => (p.name === "Eli" ? { ...p, name: "Elias" } : p));
    const grown = grow(start, people, chat(all.slice(0, 4000)))!;
    expect(grown.added).toBe(2500);
    expect(grown.parsed.messages).toEqual(all);
    expect(new Set(names(grown.people).map(String))).toEqual(new Set([["Elias", "Eli", count(all, "Eli")], ["Nora", "Nora", count(all, "Nora")]].map(String)));
  });

  it("keeps people joined who were joined, and brings in who is new", () => {
    const [nora, sam, okafor] = ["Nora", "Sam", "Sam Okafor"];
    const group = all.map((m, i) => ({ ...m, from: i < 5000 ? [nora, "Dev", sam][i % 3] : [nora, "Dev", okafor][i % 3] }));
    const later = chat(group.slice(4000), { title: "Quiz" });
    const list = listPeople(later);
    const [a, b] = [sam, okafor].map((n) => list.find((p) => p.name === n)!);
    const joined = mergePeople(list, b, a);
    const earlier = group.slice(0, 4500).map((m, i) => (i < 50 && m.from === "Dev" ? { ...m, from: "Ines" } : m));
    const grown = grow(later, joined, chat(earlier, { title: "Quiz" }))!;
    expect(grown.people.map((p) => p.name).sort()).toEqual(["Dev", "Ines", "Nora", "Sam Okafor"]);
    expect(grown.people.find((p) => p.name === "Sam Okafor")!.messages).toBe(2000);
    expect(grown.people.reduce((n, p) => n + p.messages, 0)).toBe(6000);
  });

  it("asks before it puts two different chats together, and then knows who is who", () => {
    const imessage = (messages: RawMessage[], title: string) => chat(messages, { source: "imessage", title, me: "Me" });
    const mine = all.map((m) => ({ ...m, from: m.from === "Nora" ? "Me" : "+15550100" }));
    const phone = imessage(mine.filter((_, i) => i % 4), "+15550100");
    const email = imessage(mine.filter((_, i) => i % 4 === 0).map((m) => (m.from === "Me" ? m : { ...m, from: "eli@example.com" })), "eli@example.com");
    const people = listPeople(phone).map((p) => (p.name === "Me" ? p : { ...p, name: "Eli" }));
    expect(grow(phone, people, email)).toBeNull();
    const grown = grow(phone, people, email, true)!;
    expect(grown.parsed.messages.map((m) => m.text)).toEqual(all.map((m) => m.text));
    expect(new Set(grown.people.map((p) => p.name))).toEqual(new Set(["Me", "Eli"]));
    expect(grown.people.find((p) => p.name === "Eli")!.aliases).toEqual(["+15550100", "eli@example.com"]);
    // Two chats with nobody in common but the reader stay four, or three, people.
    const other = imessage(chatter(400, ["Me", "+15550199"], 3), "+15550199");
    expect(grow(grown.parsed, [...grown.people, { name: "Dev", aliases: ["Dev"], messages: 0 }], other, true)!.people).toHaveLength(4);
  });
});

describe("an export that says it isn't everything", () => {
  const most: Cut = { why: "most", most: 40_000 };
  const built = (parsed: ParsedChat) => {
    const people = listPeople(parsed);
    return buildChat(parsed, people, people[0], "friend");
  };

  it("says so to whoever reads it, and nobody calls it the beginning", () => {
    const whole = built(chat(all));
    const part = built(chat(all, { cut: most }));
    expect(transcript(part)).toBe(`[older messages may be missing here]\n${transcript(whole)}`);
    // Not at the top of every part of it.
    expect(transcript(part, [[100, 200]])).not.toContain("missing");
    expect(facts(part, measure(part)).join("\n")).toContain("An export only holds the latest 40,000 or so, so don't call this the beginning.");
    const notes = (c: typeof whole) => findMoments(c, measure(c), 20).map((m) => m.note);
    expect(notes(whole)).toContain("So this is how it started.");
    expect(notes(part)).not.toContain("So this is how it started.");
    const said = (cut: Cut) => facts(built(chat(all, { cut })), measure(whole)).find((f) => !facts(whole, measure(whole)).includes(f));
    expect(said({ why: "year" })).toContain("exactly one year");
    const span: [number, number] = [all[0].at, all[5999].at];
    expect(said({ why: "part", here: [[1, ...span], [3, ...span]], full: false })).toMatch(/not all of them were there\.$/);
    expect(said({ why: "part", here: [[2, ...span]], full: true })).toContain("That includes the latest messages, so this isn't how things stand now, and the oldest, so don't call this the beginning.");
    // The beginning is here when only something in the middle is missing.
    const middle = built(chat(all, { cut: { why: "part", here: [[1, ...span], [3, ...span]], full: false } }));
    expect(notes(middle)).toContain("So this is how it started.");
    expect(transcript(middle)).toBe(transcript(whole));
  });

  it("stops saying so once an older export is added", () => {
    expect(join(chat(all.slice(2500), { cut: most }), chat(all.slice(0, 4000)))!.cut).toBeUndefined();
    expect(join(chat(all.slice(0, 4000), { cut: { why: "year" } }), chat(all.slice(2500), { cut: most }))!.cut).toEqual({ why: "year" });
    const saved = built(chat(all.slice(2500), { cut: most }));
    expect(saved.cut).toEqual(most);
    expect(addMore(saved, chat(all))!.chat.cut).toBeUndefined();
    expect(addMore(saved, chat(all.slice(3000)))!.chat.cut).toEqual(most);
  });

  it("keeps what the app wrote in between, wherever it goes", () => {
    const sent = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
    const left = (i: number): RawMessage => ({ ...all[i], notices: [[all[i].at, "You blocked this person"]] });
    const older = chat([...all.slice(0, 100), left(100), ...all.slice(101, 3000)]);
    const newer = chat([...all.slice(2000, 5999), left(5999)]);
    const found = (messages: { notices?: unknown[] }[]) => messages.flatMap((m, i) => (m.notices ? [i] : []));
    const whole = join(newer, older)!;
    expect(found(whole.messages)).toEqual([100, 5999]);
    const saved = built(newer);
    expect(found(addMore(saved, older)!.chat.messages)).toEqual([100, 5999]);
    const packed = sent(pack(built(whole)));
    expect(unpack(packed).messages).toEqual(built(whole).messages);
    expect(unpackMore(sent(packMore(whole))).messages).toEqual(whole.messages);
    for (const bad of ["left", [["yesterday", "left"]], [[all[0].at]], [[all[0].at, "x".repeat(501)]], [[all[0].at, 7]]]) {
      expect(() => unpack({ ...packed, messages: [[all[0].at, 0, "hi", "text", bad], ...packed.messages] })).toThrow();
    }
    // A phone that was somewhere else shows another time, for these lines too.
    const HOURS = 9 * 3_600_000;
    const travelled = { ...older, messages: older.messages.map((m): RawMessage => ({ ...m, at: m.at + HOURS, ...(m.notices && { notices: [[m.at + HOURS, "You blocked this person"]] }) })) };
    expect(join(newer, travelled)!.messages[100].notices).toEqual([[all[100].at, "You blocked this person"]]);
  });

  it("arrives with what it says", () => {
    const sent = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
    for (const cut of [most, { why: "year" }, { why: "part", here: [[12, all[0].at, all[5999].at]], full: true }] as Cut[]) {
      const holes: [number, number][] = [[all[10].at, all[11].at]];
      expect(unpack(sent(pack(built(chat(all, { cut, holes })))))).toMatchObject({ cut, holes });
      expect(unpackMore(sent(packMore(chat(all, { cut, holes }))))).toMatchObject({ cut, holes, title: "Eli" });
    }
    const packed = pack(built(chat(all)));
    expect(unpack(sent(packed))).not.toHaveProperty("cut");
    const file = [1, all[0].at, all[9].at];
    const odd = [[], [[2_000_000_000, ...file.slice(1)]], [["../../etc/passwd", ...file.slice(1)]], [[1, file[2], file[1]]], [[1]]].map((here) => ({ why: "part", here, full: true }));
    for (const cut of [null, "year", { why: "because" }, { why: "most", most: "all" }, { why: "part" }, { why: "part", here: [file] }, ...odd]) {
      expect(() => unpack(sent({ ...packed, cut }))).toThrow();
    }
  });
});

describe("files picked together", () => {
  const stamp = (at: number) => new Date(at).toISOString();
  const android = (messages: RawMessage[]) =>
    messages
      .map((m) => {
        const [, y, mo, d, time] = /^(\d+)-(\d+)-(\d+)T(\d+:\d+)/.exec(stamp(m.at))!;
        return `${d}/${mo}/${y}, ${time} - ${m.from}: ${m.kind === "text" ? m.text : "<Media omitted>"}`;
      })
      .join("\n");
  const iphone = (messages: RawMessage[]) =>
    messages
      .map((m) => {
        const [, y, mo, d, time] = /^(\d+)-(\d+)-(\d+)T(\d+:\d+:\d+)/.exec(stamp(m.at))!;
        return `[${d}/${mo}/${y}, ${time}] ${m.from}: ${m.kind === "text" ? m.text : "\u200eimage omitted"}`;
      })
      .join("\n");
  const file = (text: string, name: string) => new File([text], name);

  it("become one chat when they are one", async () => {
    const opened = await openExport([
      file(android(all.slice(0, 3000)), "WhatsApp Chat with Eli.txt"),
      zip({ "_chat.txt": iphone(all.slice(2000, 6000)) }, "WhatsApp Chat - Eli 2.zip"),
      file("not a picture", "IMG-20260105-WA0001.jpg"),
    ]);
    if (opened.type !== "chat") throw new Error("expected one chat");
    expect(opened.leftOut).toEqual([]);
    expect(opened.chat.messages.map((m) => [m.from, m.text])).toEqual(all.map((m) => [m.from, m.text]));
  });

  it("become a list when they aren't, and nothing goes missing without a word", async () => {
    const opened = await openExport([
      file(android(all.slice(0, 3000)), "WhatsApp Chat with Eli.txt"),
      file("Dear diary", "notes.txt"),
      file(android(chatter(500, ["Nora", "Sam"], 2)), "WhatsApp Chat with Sam.txt"),
    ]);
    if (opened.type !== "choose") throw new Error("expected a list");
    expect(opened.conversations.map((c) => [c.title, c.count])).toEqual([["Eli", 3000], ["Sam", 500]]);
    expect(opened.leftOut).toEqual(["notes.txt"]);
  });
});
