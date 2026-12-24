import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checked, ImportError, openExport } from "@/engine/parse";
import { missingFiles } from "@/engine/files";
import { join as joinChats, mix } from "@/engine/join";
import { textFromArchive } from "@/engine/parse/imessage";
import { fixMojibake } from "@/engine/parse/meta";
import { addMore, buildChat, grow, listPeople } from "@/engine/people";
import type { Cut, ParsedChat } from "@/engine/types";
import { repeat, utc, zip } from "./helpers";

const file = (text: string, name: string) => new File([text], name);
const openChat = async (...files: File[]) => {
  const opened = await openExport(files);
  if (opened.type !== "chat") throw new Error("expected one chat");
  return opened.chat;
};
const problem = async (...files: File[]) => {
  try {
    await openExport(files);
  } catch (e) {
    return e instanceof ImportError ? e.code : String(e);
  }
  return "opened";
};

const whatsapp = repeat(["05/01/2026, 14:06 - Nora: hi", "05/01/2026, 14:07 - Eli: hey"], 20);
const soup = (s: string) => Buffer.from(s, "utf8").toString("latin1");

/** A conversation as Instagram writes it, latest message first. */
const thread = (title: string, n: number, older = 0) =>
  JSON.stringify({
    participants: [{ name: soup("Zoë") }, { name: "Eli" }],
    messages: Array.from({ length: n }, (_, i) => ({
      sender_name: i % 2 ? "Eli" : soup("Zoë"),
      timestamp_ms: 1_767_600_000_000 - (older + i) * 60_000,
      content: soup(i % 2 ? "café 🙂" : "ok"),
    })),
    title: soup(title),
    thread_path: `inbox/${title.toLowerCase().replace(/\W/g, "")}_1`,
  });

describe("zips", () => {
  it("finds the text in an iPhone WhatsApp zip and names it after the zip", async () => {
    const chat = await openChat(zip({ "_chat.txt": whatsapp, "photo.jpg": "x" }, "WhatsApp Chat - Eli.zip"));
    expect(chat).toMatchObject({ source: "whatsapp", title: "Eli" });
    expect(chat.messages).toHaveLength(40);
  });

  it("lists the conversations in an Instagram export, biggest first", async () => {
    const base = "your_instagram_activity/messages/inbox";
    const opened = await openExport([
      zip({
        [`${base}/zoe_1/message_1.json`]: thread("Zoë", 40),
        [`${base}/zoe_1/message_2.json`]: thread("Zoë", 10, 40),
        [`${base}/gang_2/message_1.json`]: thread("The gang", 45),
        [`${base}/short_3/message_1.json`]: thread("Too short", 4),
      }),
    ]);
    if (opened.type !== "choose") throw new Error("expected a list");
    expect(opened.conversations.map((c) => [c.title, c.count])).toEqual([
      ["Zoë", 50],
      ["The gang", 45],
    ]);
    const chat = await opened.conversations[0].open();
    expect(chat.source).toBe("instagram");
    expect(chat.messages.find((m) => m.from === "Eli")!.text).toBe("café 🙂");
    expect(chat.messages[0].at).toBeLessThan(chat.messages[49].at);
  });

  const base = "your_instagram_activity/messages/inbox";
  const listed = async (...files: File[]) => {
    const opened = await openExport(files);
    if (opened.type !== "choose") throw new Error("expected a list");
    return opened.conversations;
  };

  it("lists every conversation of a big account", async () => {
    const files = Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`${base}/friend_${i}/message_1.json`, thread(`Friend ${i}`, 30 + i)]));
    const conversations = await listed(zip(files));
    expect(conversations).toHaveLength(400);
    expect((await conversations[399].open()).messages).toHaveLength(30);
  });

  it("puts a conversation together from several zips, and counts nothing twice", async () => {
    const parts = [
      zip({ [`${base}/zoe_1/message_1.json`]: thread("Zoë", 40), [`${base}/gang_2/message_1.json`]: thread("The gang", 60) }, "part-1.zip"),
      zip({ [`${base}/zoe_1/message_2.json`]: thread("Zoë", 40, 40) }, "part-2.zip"),
      // An older export of the same account.
      zip({ [`${base}/zoe_1/message_1.json`]: thread("Zoë", 60, 30) }, "last-year.zip"),
    ];
    const conversations = await listed(...parts);
    expect(conversations.map((c) => [c.title, c.count])).toEqual([["Zoë", 90], ["The gang", 60]]);
  });

  it("opens a WhatsApp chat that sits in a folder, and not the text file somebody sent in it", async () => {
    const chat = await openChat(zip({ "WhatsApp Chat - Eli/_chat.txt": whatsapp, "WhatsApp Chat - Eli/00000012-poem.txt": "Roses are red" }, "Archive.zip"));
    expect(chat).toMatchObject({ title: "Eli" });
    const android = await openChat(zip({ "WhatsApp Chat with Sam.txt": whatsapp, "forwarded.txt": repeat(["05/01/2026, 14:06 - A: hi", "05/01/2026, 14:07 - B: hey"], 30) }));
    expect(android).toMatchObject({ title: "Sam" });
    expect(android.messages).toHaveLength(40);
  });

  it("opens a folder that has been unpacked already", async () => {
    const folder = (name: string, files: Record<string, string>) => ({
      name,
      files: Object.entries(files).map(([path, text]) => ({ path: `${name}/${path}`, file: file(text, path.split("/").at(-1)!) })),
    });
    const account = folder("instagram-eli", { [`${base}/zoe_1/message_1.json`]: thread("Zoë", 40), [`${base}/gang_2/message_1.json`]: thread("The gang", 45), "media/cat.jpg": "" });
    const opened = await openExport([account]);
    if (opened.type !== "choose") throw new Error("expected a list");
    expect(opened.conversations.map((c) => [c.title, c.count])).toEqual([["The gang", 45], ["Zoë", 40]]);

    const whatsApp = await openExport([folder("WhatsApp Chat - Eli", { "_chat.txt": whatsapp, "00000001-PHOTO.jpg": "" })]);
    expect(whatsApp).toMatchObject({ type: "chat", chat: { title: "Eli" }, leftOut: [] });

    // A folder with zips in it is as good as the zips.
    const zips = await openExport([{ name: "Downloads", files: [{ path: "Downloads/a.zip", file: zip({ "WhatsApp Chat with Sam.txt": whatsapp }) }] }]);
    expect(zips).toMatchObject({ type: "chat", chat: { title: "Sam" } });
    await expect(openExport([folder("Holiday", { "cat.jpg": "" })])).rejects.toMatchObject({ code: "no-chat-in-zip" });
  });

  it("doesn't let one file that can't be read spoil the others", async () => {
    const opened = await openExport([
      file(whatsapp, "WhatsApp Chat with Eli.txt"),
      zip({ [`${base}/zoe_1/message_1.json`]: thread("Zoë", 5) }, "short.zip"),
      new File(["PK\u0003\u0004 and then nothing"], "broken.zip"),
    ]);
    expect(opened).toMatchObject({ type: "chat", chat: { title: "Eli" }, leftOut: ["broken.zip"] });
  });

  it("says what is wrong with an HTML export and with a zip of something else", async () => {
    expect(await problem(zip({ "messages/inbox/a_1/message_1.html": "<html>" }))).toBe("html-export");
    expect(await problem(zip({ "holiday/photo.jpg": "x" }))).toBe("no-chat-in-zip");
  });
});

describe("Messenger", () => {
  it("reads the encrypted chat format", async () => {
    const chat = await openChat(
      file(
        JSON.stringify({
          participants: ["Nora", "Eli"],
          threadName: "Nora_12",
          messages: Array.from({ length: 32 }, (_, i) => ({
            isUnsent: i === 3,
            media: i === 4 ? [{ uri: "./media/1.jpeg" }] : [],
            senderName: i % 2 ? "Eli" : "Nora",
            text: i === 4 ? "" : `line ${i}`,
            timestamp: 1_767_600_000_000 + i,
            type: "text",
          })),
        }),
        "Nora_12.json",
      ),
    );
    expect(chat.messages).toHaveLength(32);
    expect(chat.messages[3].kind).toBe("deleted");
    expect(chat.messages[4].kind).toBe("photo");
  });
  it("tells what the app wrote from what people wrote, and drops neither", async () => {
    const lines: [string, string][] = [
      ["Zoë Lang", "I left the oven on"],
      ["Zoë Lang", "you never sent a photo"],
      ["Eli", "we missed the bus and mum added a dog to the group chat"],
      ["Zoë Lang", "Zoë named the group Quiz."],
      ["Eli", "Eli set the nickname for Zoë Lang to Boss."],
      ["Eli", "Liked a message"],
      ["Zoë Lang", "Zoë sent an attachment."],
      ["Eli", ""],
      ["Eli", "You sent an attachment."],
    ];
    const messages = Array.from({ length: 54 }, (_, i) => ({ sender_name: soup(lines[i % 9][0]), timestamp_ms: 1_767_600_000_000 + i * 60_000, content: soup(lines[i % 9][1]) || undefined }));
    const chat = await openChat(file(JSON.stringify({ participants: [{ name: soup("Zoë Lang") }, { name: "Eli" }], title: "Quiz", messages }), "message_1.json"));
    expect(chat.messages).toHaveLength(36);
    expect(chat.messages.slice(0, 6).map((m) => [m.kind, m.text])).toEqual([
      ["text", "I left the oven on"],
      ["text", "you never sent a photo"],
      ["text", "we missed the bus and mum added a dog to the group chat"],
      ["media", ""],
      ["empty", ""],
      ["media", ""],
    ]);
    expect(chat.messages[2].notices!.map(([, text]) => text)).toEqual(["Zoë named the group Quiz.", "Eli set the nickname for Zoë Lang to Boss.", "Eli: Liked a message"]);
  });
  it("repairs broken accents without touching good ones", () => {
    expect(fixMojibake(soup("naïve ❤️"))).toBe("naïve ❤️");
    expect(fixMojibake("naïve ❤️")).toBe("naïve ❤️");
    expect(fixMojibake("Zoë")).toBe("Zoë");
  });
});

describe("a chat that may not be all there", () => {
  const cut = async (...files: File[]) => (await openChat(...files)).cut;
  const lines = (n: number, line = (i: number) => `message ${i}`) =>
    file(
      Array.from({ length: n }, (_, i) => {
        const at = new Date(Date.UTC(2020, 0, 1) + i * 600_000).toISOString();
        return `${at.slice(8, 10)}/${at.slice(5, 7)}/${at.slice(0, 4)}, ${at.slice(11, 16)} - ${i % 2 ? "Eli" : "Nora"}: ${line(i)}`;
      }).join("\n"),
      "WhatsApp Chat with Eli.txt",
    );

  it("is as long as WhatsApp's exports get", async () => {
    expect(await cut(lines(40_000))).toEqual({ why: "most", most: 40_000 });
    expect(await cut(lines(40_013))).toEqual({ why: "most", most: 40_000 });
    for (const n of [10_000, 25_000, 61_000]) expect(await cut(lines(n))).toBeUndefined();
    const withPhotos = (i: number) => (i % 7 ? `message ${i}` : `IMG-20200101-WA${i}.jpg (file attached)`);
    expect(await cut(lines(10_000, withPhotos))).toEqual({ why: "most", most: 10_000 });
    expect(await cut(lines(40_000, withPhotos))).toBeUndefined();
  });

  const lacks = (c: Cut | undefined) => (c?.why === "part" ? missingFiles(c) : c);

  it("is a file that has others next to it", async () => {
    const part = (n: number, count: number, older: number, name = `message_${n}.json`) => file(thread("Zoë", count, older), name);
    const one = part(1, 10_000, 0);
    expect(lacks(await cut(one))).toEqual([2]);
    const gap = await openChat(one, part(3, 200, 20_000));
    expect(lacks(gap.cut)).toEqual([2]);
    // What was in there is missing. It was no silence.
    expect(gap.holes).toEqual([[gap.messages[199].at, gap.messages[200].at]]);
    expect(gap.holes![0][1] - gap.holes![0][0]).toBe((20_000 - 9_999) * 60_000);
    expect(lacks(await cut(part(2, 300, 10_000)))).toEqual([1]);
    expect(lacks(await cut(part(2, 10_000, 10_000)))).toEqual([1, 3]);
    const whole = await openChat(part(2, 500, 10_000), one);
    expect(whole.messages).toHaveLength(10_500);
    expect(whole.cut).toBeUndefined();
    expect(await cut(part(1, 300, 0))).toBeUndefined();
    // A name that somebody else made up.
    expect(await cut(part(1, 300, 0, "message_1767600000000.json"))).toBeUndefined();
    expect(await cut(one, file(JSON.stringify({ participants: [{ name: "Eli" }], messages: [], title: "Zoë", thread_path: "inbox/zo_1" }), "message_2.json"))).toBeUndefined();
  });

  describe("comes in files that are added one by one", () => {
    // A busy chat: seven messages a minute at times, and hardly two the same. Four files, and the last is short.
    const total = 30_400;
    const said = (i: number) => (i % 5 ? `${"what a day it was when".split(" ")[i % 6 % 5]} number ${i} was sent to you` : ["ok", "haha", "no"][i % 3]);
    const at = (i: number) => 1_767_600_000_000 - Math.floor(i / 7) * 60_000 - (i % 7) * 1_700;
    const busy = (n: number, title = "Zoë") => {
      const from = (n - 1) * 10_000;
      const messages = Array.from({ length: Math.min(10_000, total - from) }, (_, k) => ({ sender_name: (from + k) % 3 ? "Eli" : soup("Zoë"), timestamp_ms: at(from + k), content: soup(said(from + k)) }));
      return file(JSON.stringify({ participants: [{ name: soup("Zoë") }, { name: "Eli" }], title: soup(title), thread_path: `inbox/${title.length}_1`, messages }), `message_${n}.json`);
    };
    const texts = (c: { messages: { text: string }[] }) => c.messages.map((m) => m.text);
    const everything = Array.from({ length: total }, (_, k) => said(total - 1 - k));
    let whole: ParsedChat;
    const steps = async (...picks: number[][]) => {
      const lacking: unknown[] = [];
      let chat: ParsedChat | null = null;
      for (const pick of picks) {
        const next = await openChat(...pick.map((n) => busy(n)));
        chat = chat ? joinChats(chat, next) : next;
        if (!chat) throw new Error("taken for a different chat");
        lacking.push(lacks(chat.cut));
      }
      return { chat: chat!, lacking };
    };
    beforeAll(async () => {
      whole = await openChat(...[4, 2, 1, 3].map((n) => busy(n)));
    });

    it("is whole when all of them are picked at once", () => {
      expect(texts(whole)).toEqual(everything);
      expect(whole).not.toHaveProperty("cut");
      expect(whole).not.toHaveProperty("holes");
    });

    it("becomes whole in any order, and says each time what is still missing", async () => {
      for (const [picks, lacking] of [
        [[[1], [2], [3], [4]], [[2], [3], [4], undefined]],
        [[[1, 4], [3], [2]], [[2, 3], [2], undefined]],
        [[[1, 4], [2, 3]], [[2, 3], undefined]],
        [[[1, 3], [2, 4]], [[2, 4], undefined]],
        [[[4], [2], [1], [3]], [[1, 2, 3], [1, 3], [3], undefined]],
        [[[2, 3, 4], [1, 2]], [[1], undefined]],
      ] as [number[][], unknown[]][]) {
        const done = await steps(...picks);
        expect(done.lacking).toEqual(lacking);
        expect(texts(done.chat)).toEqual(everything);
        expect(done.chat.messages).toEqual(whole.messages);
        expect(done.chat.holes).toBeUndefined();
      }
    });

    it("has a hole where a file is missing, however short that is", async () => {
      const { chat } = await steps([1, 4], [3]);
      const ends = [chat.messages.length - 10_001, chat.messages.length - 10_000].map((i) => chat.messages[i].at);
      expect(chat.holes).toEqual([ends]);
      expect(ends[1] - ends[0]).toBeLessThan(2 * 86_400_000);
    });

    it("becomes whole after it has been saved, under the names they gave", async () => {
      const { chat } = await steps([1, 4]);
      const people = listPeople(chat).map((p) => (p.name === "Eli" ? { ...p, name: "Elias" } : p));
      const grown = addMore(buildChat(chat, people, people[0], "friend"), await openChat(busy(3), busy(2)))!;
      expect(grown).toMatchObject({ added: 20_000, strangers: [] });
      expect(texts(grown.chat)).toEqual(everything);
      expect([grown.chat.cut, grown.chat.holes]).toEqual([undefined, undefined]);
    });

    it("isn't made whole by the files of another chat", async () => {
      const { chat } = await steps([1, 4]);
      const other = await openChat(busy(2, "Zoë at work"), busy(3, "Zoë at work"));
      expect(lacks(mix(chat, other).cut)).toEqual([2, 3]);
    });
  });

  it("keeps what was sent twice in one second, and drops what is in two exports", async () => {
    const twice = (extra: number) =>
      JSON.stringify({
        participants: [{ name: "Zoe" }, { name: "Eli" }],
        title: "Zoe",
        messages: Array.from({ length: 40 + extra }, (_, i) => ({ sender_name: i % 4 < 2 ? "Eli" : "Zoe", timestamp_ms: 1_767_600_000_000 - Math.floor(i / 2) * 60_000 - (i % 2) * 300, content: i % 8 < 2 ? "haha" : `${i}` })),
      });
    const once = await openChat(file(twice(0), "message_1.json"));
    expect(once.messages).toHaveLength(40);
    expect(once.messages.filter((m) => m.text === "haha")).toHaveLength(10);
    expect(once.messages.slice(-4).map((m) => m.text)).toEqual(["3", "2", "haha", "haha"]);
    const base = "messages/inbox/zoe_1/message_1.json";
    const opened = await openExport([zip({ [base]: twice(0), "messages/inbox/x_2/message_1.json": thread("X", 40) }), zip({ [base]: twice(10) })]);
    if (opened.type !== "choose") throw new Error("expected a list");
    expect(opened.conversations.map((c) => c.count)).toEqual([50, 40]);
  });

  it("can be completed with a file that is too short to be a chat of its own", async () => {
    const last = file(thread("Zoë", 7, 10_000), "message_2.json");
    await expect(openExport([last])).rejects.toMatchObject({ code: "too-short" });
    const opened = await openExport([last], 1);
    if (opened.type !== "chat") throw new Error("expected one chat");
    const first = await openChat(file(thread("Zoë", 10_000), "message_1.json"));
    const people = listPeople(first);
    const grown = grow(first, people, opened.chat)!;
    expect(grown.added).toBe(7);
    expect(grown.parsed.messages).toHaveLength(10_007);
  });

  it("goes back exactly a year", async () => {
    const days = (n: number) =>
      JSON.stringify({
        participants: [{ name: "Zoe" }, { name: "Eli" }],
        messages: Array.from({ length: n }, (_, i) => ({ sender_name: i % 2 ? "Eli" : "Zoe", timestamp_ms: 1_767_600_000_000 - i * 86_400_000, content: `day ${i}` })),
        title: "Zoe",
      });
    expect(await cut(file(days(364), "message_1.json"))).toEqual({ why: "year" });
    expect(await cut(file(days(900), "message_1.json"))).toBeUndefined();
    const opened = await openExport([zip({ [`messages/inbox/zoe_1/message_1.json`]: days(364), [`messages/inbox/new_2/message_1.json`]: days(40) })]);
    if (opened.type !== "choose") throw new Error("expected a list");
    expect((await opened.conversations[1].open()).cut).toEqual({ why: "year" });
  });
});

it("splits what is too long for one message, and loses none of it", () => {
  const book = Array.from({ length: 30_000 }, (_, i) => `word${i}`).join(" ");
  const emoji = "😂".repeat(40_000);
  const messages = Array.from({ length: 30 }, (_, i) => ({ at: i, from: i % 2 ? "Eli" : "Nora", text: `m${i}`, kind: "text" as const }));
  const chat = checked({ source: "whatsapp", title: null, messages: [...messages, { at: 31, from: "Eli", text: book, kind: "photo" }, { at: 32, from: "Nora", text: emoji, kind: "text" }] });
  const from = (name: string) => chat.messages.slice(30).filter((m) => m.from === name);
  expect(from("Eli").map((m) => m.text).join(" ")).toBe(book);
  expect(from("Eli").map((m) => m.kind)).toEqual(["photo", ...from("Eli").slice(1).map(() => "text")]);
  expect(from("Nora").map((m) => m.text).join("")).toBe(emoji);
  for (const m of chat.messages) {
    expect(m.text.length).toBeLessThanOrEqual(30_000);
    expect(m.text.isWellFormed()).toBe(true);
  }
  // What the app wrote after it comes after all of it.
  const last = checked({ source: "whatsapp", title: null, messages: [...messages, { at: 31, from: "Eli", text: book, kind: "text", notices: [[32, "Eli left"]] }] }).messages.slice(30);
  expect(last.map((m) => m.notices)).toEqual([...last.slice(1).map(() => undefined), [[32, "Eli left"]]]);
});

it("turns down more than it can carry, instead of leaving some of it out", () => {
  const [a, b] = ["Nora", "Eli"].map((from) => ({ at: 1, from, text: "hi", kind: "text" as const }));
  const many = (n: number) => () => checked({ source: "telegram", title: null, messages: Array.from({ length: n }, (_, i) => (i % 2 ? a : b)) });
  expect(many(1_000_001)).toThrow(/over a million messages/);
  expect(many(1_000_000)).not.toThrow();
});

it("reads Telegram's result.json, one chat or all of them", async () => {
  const messages = Array.from({ length: 34 }, (_, i) => ({
    id: i,
    type: "message",
    date: `2026-01-05T14:${String(i).padStart(2, "0")}:00`,
    from: i % 2 ? "Eli" : "Nora",
    text: i === 2 ? ["see ", { type: "link", text: "https://example.com" }] : `m${i}`,
    ...(i === 5 ? { media_type: "voice_message", text: "" } : {}),
  }));
  const single = { name: "Nora", type: "personal_chat", id: 1, messages };
  const chat = await openChat(file(JSON.stringify(single), "result.json"));
  expect(chat).toMatchObject({ source: "telegram", title: "Nora" });
  expect(chat.messages[0].at).toBe(utc("2026-01-05T14:00:00"));
  expect(chat.messages[2].text).toBe("see https://example.com");
  expect(chat.messages[5].kind).toBe("voice");

  const all = await openExport([file(JSON.stringify({ chats: { list: [single] } }), "result.json")]);
  expect(all.type).toBe("choose");

  const service = [
    { id: 90, type: "service", date: "2026-01-05T14:01:30", actor: "Nora", action: "edit_group_title", title: "Quizteama" },
    { id: 91, type: "service", date: "2026-01-05T14:01:40", actor: "Nora", action: "invite_members", members: ["Ben", null, "Mia"] },
    { id: 92, type: "message", date: "2026-01-05T14:01:50", from: "Eli", text: "" },
  ];
  const renamed = await openChat(file(JSON.stringify({ ...single, messages: [...messages.slice(0, 2), ...service, ...messages.slice(2)] }), "result.json"));
  expect(renamed.messages).toHaveLength(35);
  expect(renamed.messages[1].notices!.map(([, text]) => text)).toEqual(["Nora: edit group title “Quizteama”", "Nora: invite members Ben, Mia"]);
  expect(renamed.messages[2]).toMatchObject({ from: "Eli", kind: "empty" });

  // Somebody who has deleted their account still said what they said.
  const gone = messages.map((m, i) => (i % 2 ? { ...m, from: null, from_id: i % 4 === 1 ? "user7" : "user8" } : m));
  const quiz = await openChat(file(JSON.stringify({ ...single, name: null, messages: gone }), "result.json"));
  expect(quiz.messages).toHaveLength(34);
  expect(new Set(quiz.messages.map((m) => m.from))).toEqual(new Set(["Nora", "Deleted account", "Deleted account 2"]));
});

it("reads LINE", async () => {
  const day = repeat(["14:06\tゆき\tこんにちは", "14:07\tSam\t[スタンプ]", "14:08\tゆき\t☎ 通話時間 0:32"], 12);
  const chat = await openChat(
    file(`[LINE] ゆきとのトーク履歴\n保存日時：2026/01/05 20:00\n\n2026/01/05(月)\n${day}`, "[LINE]ゆき.txt"),
  );
  expect(chat).toMatchObject({ source: "line", title: "ゆき" });
  expect(chat.messages.slice(0, 3)).toEqual([
    { at: utc("2026-01-05T14:06"), from: "ゆき", text: "こんにちは", kind: "text" },
    { at: utc("2026-01-05T14:07"), from: "Sam", text: "", kind: "sticker" },
    { at: utc("2026-01-05T14:08"), from: "ゆき", text: "", kind: "call" },
  ]);
});

describe("KakaoTalk", () => {
  it("reads the phone format", async () => {
    const body = repeat(["2026년 1월 5일 오후 2:06, 민수 : 안녕", "2026년 1월 5일 오후 2:07, 지은 : 사진"], 16);
    const chat = await openChat(
      file(`민수 님과 카카오톡 대화\n저장한 날짜 : 2026년 1월 5일 오후 8:00\n\n2026년 1월 5일 오후 2:06\n${body}`, "KakaoTalk.txt"),
    );
    expect(chat.title).toBe("민수");
    expect(chat.messages[0]).toEqual({ at: utc("2026-01-05T14:06"), from: "민수", text: "안녕", kind: "text" });
    expect(chat.messages[1].kind).toBe("photo");
  });
  it("keeps who came and went", async () => {
    const body = repeat(["2026년 1월 5일 오후 2:06, 민수 : 안녕", "2026년 1월 5일 오후 2:07, 지은 : 응"], 16);
    const chat = await openChat(file(`민수 님과 카카오톡 대화\n저장한 날짜 : 2026년 1월 5일 오후 8:00\n\n2026년 1월 5일 오후 2:06\n${body}\n2026년 1월 5일 오후 2:09, 민수님이 나갔습니다.`, "KakaoTalk.txt"));
    expect(chat.messages).toHaveLength(32);
    expect(chat.messages[31].notices).toEqual([[utc("2026-01-05T14:09"), "민수님이 나갔습니다."]]);
  });
  it("reads the Windows format", async () => {
    const body = repeat(["[민수] [오전 9:06] 안녕", "두번째 줄", "[지은] [오후 12:07] 응"], 16);
    const chat = await openChat(
      file(`민수 님과 카카오톡 대화\n저장한 날짜 : 2026-01-05 20:00:00\n\n--------------- 2026년 1월 5일 월요일 ---------------\n${body}`, "k.txt"),
    );
    expect(chat.messages[0]).toMatchObject({ at: utc("2026-01-05T09:06"), text: "안녕\n두번째 줄" });
    expect(chat.messages[1].at).toBe(utc("2026-01-05T12:07"));
  });
  it("reads the Mac CSV", async () => {
    const body = repeat(['2026-01-05 14:06:32,"민수","he said ""hi"""', '2026-01-05 14:07:00,"지은","two\nlines"'], 16);
    const chat = await openChat(file(`Date,User,Message\n${body}\n`, "k.csv"));
    expect(chat.messages[0].text).toBe('he said "hi"');
    expect(chat.messages[1].text).toBe("two\nlines");
  });
});

describe("iMessage", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "chatdb-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const archive = (text: string) => {
    const body = Buffer.from(text);
    const length =
      body.length < 128 ? Buffer.from([body.length]) : Buffer.from([0x81, body.length & 255, body.length >> 8]);
    return Buffer.concat([
      Buffer.from("\x04\x0bstreamtyped\x81\xe8\x03\x84\x01@\x84\x84\x84\x12NSAttributedString\0\x84\x84\bNSObject\0\x85\x92\x84\x84\x84\bNSString\x01\x94\x84\x01+", "latin1"),
      length,
      body,
      Buffer.from("\x86\x84\x02iI\x01", "latin1"),
    ]);
  };

  it("reads a Mac's message database, including what is still in the write-ahead log", async () => {
    const path = join(dir, "chat.db");
    const db = new DatabaseSync(path);
    db.exec(`
      PRAGMA page_size = 4096; PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0;
      CREATE TABLE handle (ROWID INTEGER PRIMARY KEY AUTOINCREMENT UNIQUE, id TEXT NOT NULL, country TEXT, service TEXT NOT NULL, UNIQUE (id, service));
      CREATE TABLE chat (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT UNIQUE NOT NULL, style INTEGER, chat_identifier TEXT, display_name TEXT);
      CREATE TABLE chat_handle_join (chat_id INTEGER REFERENCES chat (ROWID) ON DELETE CASCADE, handle_id INTEGER, UNIQUE(chat_id, handle_id));
      CREATE TABLE message (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT UNIQUE NOT NULL, text TEXT, handle_id INTEGER DEFAULT 0, attributedBody BLOB, date INTEGER, is_from_me INTEGER DEFAULT 0, item_type INTEGER DEFAULT 0, balloon_bundle_id TEXT, associated_message_type INTEGER DEFAULT 0, is_audio_message INTEGER DEFAULT 0);
      CREATE TABLE chat_message_join (chat_id INTEGER, message_id INTEGER, message_date INTEGER DEFAULT 0, PRIMARY KEY (chat_id, message_id));
      CREATE TABLE attachment (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT, mime_type TEXT, is_sticker INTEGER DEFAULT 0);
      CREATE TABLE message_attachment_join (message_id INTEGER, attachment_id INTEGER, UNIQUE(message_id, attachment_id));
      INSERT INTO handle VALUES (1, '+15550100', 'us', 'iMessage'), (2, '+15550100', 'us', 'SMS'), (3, 'ines@example.com', 'us', 'iMessage');
      INSERT INTO chat VALUES (1, 'a', 45, '+15550100', ''), (2, 'b', 45, '+15550100', ''), (3, 'c', 43, 'chat99', 'Quiz');
      INSERT INTO chat_handle_join VALUES (1, 1), (2, 2), (3, 1), (3, 3);
      INSERT INTO attachment VALUES (1, 'x', 'image/heic', 0);
      ALTER TABLE message ADD COLUMN date_retracted INTEGER DEFAULT 0;
    `);
    const start = Date.UTC(2026, 0, 5, 14, 6) - Date.UTC(2001, 0, 1);
    const add = db.prepare(
      "INSERT INTO message (guid, text, attributedBody, handle_id, date, is_from_me, item_type, associated_message_type, date_retracted) VALUES (?,?,?,?,?,?,?,?,?)",
    );
    const join1 = db.prepare("INSERT INTO chat_message_join VALUES (?,?,?)");
    const insert = (chat: number, i: number, text: string | null, body: Buffer | null, extra = [0, 0, 0]) => {
      const date = BigInt(start + i * 60_000) * 1_000_000n;
      const mine = i % 2;
      const { lastInsertRowid } = add.run(`g${chat}-${i}`, text, body, mine ? 0 : chat === 2 ? 2 : 1, date, mine, ...extra);
      join1.run(chat, lastInsertRowid, date);
      return Number(lastInsertRowid);
    };
    db.exec("BEGIN");
    for (let i = 0; i < 3000; i++) insert(1, i, i % 3 ? `m${i}` : null, i % 3 ? null : archive(`archived ${i}`));
    const long = "a long story. ".repeat(900);
    insert(1, 3000, null, archive(long)); // spills into overflow pages
    const photo = insert(1, 3001, "\ufffc", null);
    db.exec(`INSERT INTO message_attachment_join VALUES (${photo}, 1)`);
    insert(1, 3002, "Loved “m1”", null, [0, 2000, 0]);
    insert(1, 3003, null, null, [2, 0, 0]);
    insert(1, 3004, null, null, [0, 0, 5]);
    // Two that don't say who they came from.
    for (const i of [3006, 3008]) db.exec(`UPDATE message SET handle_id = 0 WHERE ROWID = ${insert(1, i, `anonymous ${i}`, null)}`);
    for (let i = 4000; i < 4010; i++) insert(2, i, `sms ${i}`, null);
    for (let i = 0; i < 31; i++) insert(3, i, `quiz ${i}`, null);
    db.exec("COMMIT; PRAGMA wal_checkpoint(TRUNCATE);");
    insert(1, 5000, "only in the log", null);

    const read = (name: string) => new File([readFileSync(join(dir, name))], name);
    const opened = await openExport([read("chat.db"), read("chat.db-wal")]);
    const without = await openExport([read("chat.db")]);
    db.close();
    if (opened.type !== "choose" || without.type !== "choose") throw new Error("expected a list");

    expect(opened.conversations.map((c) => c.title)).toEqual(["+15550100", "Quiz"]);
    const chat = await opened.conversations[0].open();
    expect(chat.me).toBe("Me");
    expect(chat.messages).toHaveLength(3000 + 3 + 2 + 10 + 1);
    expect(chat.messages.filter((m) => m.text.startsWith("anonymous")).map((m) => m.from)).toEqual(["+15550100", "+15550100"]);
    expect(chat.messages[0].text).toBe("archived 0");
    expect(chat.messages[1]).toMatchObject({ from: "Me", text: "m1" });
    expect(chat.messages[3000].text).toBe(long.trim());
    expect(chat.messages[3001].kind).toBe("photo");
    expect(chat.messages[3002].kind).toBe("deleted");
    expect(chat.messages.at(-1)!.text).toBe("only in the log");
    expect((await without.conversations[0].open()).messages.at(-1)!.text).toBe("sms 4009");
  });

  it("reads long archived text", () => {
    const long = "é".repeat(300);
    expect(textFromArchive(archive(long))).toBe(long);
    expect(textFromArchive(new Uint8Array([1, 2, 3]))).toBe("");
  });

  it("reads imessage-exporter text files", async () => {
    const chat = await openChat(
      file(
        repeat(
          [
            "Jan 05, 2026  2:06:09 PM (Read by you after 23 seconds)",
            "Nora",
            "are we still on",
            "for Saturday",
            "Tapbacks:",
            "    Loved by Me",
            "",
            "Jan 05, 2026  2:07:00 PM",
            "Me",
            "attachments/1/IMG_2.heic",
            "yes",
            "",
          ],
          16,
        ),
        "Nora.txt",
      ),
    );
    expect(chat).toMatchObject({ source: "imessage", title: "Nora", me: "Me" });
    expect(chat.messages[0]).toMatchObject({ at: utc("2026-01-05T14:06:09"), text: "are we still on\nfor Saturday" });
    expect(chat.messages[1]).toMatchObject({ kind: "photo", text: "yes" });
  });

  it("reads iMazing spreadsheets", async () => {
    const head = "Chat Session,Message Date,Delivered Date,Read Date,Edited Date,Service,Type,Sender ID,Sender Name,Status,Replying to,Subject,Text,Attachment,Attachment type";
    const rows = repeat(
      [
        'Nora,2026-01-05 14:06:09,,,,iMessage,Incoming,+15550100,Nora,Read,,,"well, hello",,',
        "Nora,2026-01-05 14:07:00,,,,iMessage,Outgoing,,,Sent,,,,IMG_2.heic,Image",
      ],
      16,
    );
    const opened = await openExport([file(`${head}\n${rows}`, "Messages.csv")]);
    if (opened.type !== "choose") throw new Error("expected a list");
    const chat = await opened.conversations[0].open();
    expect(chat.messages[0]).toMatchObject({ from: "Nora", text: "well, hello" });
    expect(chat.messages[1]).toMatchObject({ from: "Me", kind: "photo" });
  });
});

describe("files that can't be read", () => {
  it.each([
    ["an empty file", file("", "a.txt"), "empty"],
    ["a letter", file("Dear Sam,\nhow are you?", "a.txt"), "not-an-export"],
    ["a web page", file("<!DOCTYPE html><html></html>", "a.html"), "html-export"],
    ["someone else's JSON", file('{"a":1}', "a.json"), "not-an-export"],
    ["a chat with ten messages", file(repeat(["05/01/2026, 14:06 - A: x", "05/01/2026, 14:07 - B: y"], 5), "a.txt"), "too-short"],
    ["a monologue", file(repeat(["05/01/2026, 14:06 - A: x"], 40), "a.txt"), "one-person"],
    ["half a zip", new File([new Uint8Array([0x50, 0x4b, 3, 4, 0, 0])], "a.zip"), "unreadable"],
  ])("%s", async (_, f, code) => {
    expect(await problem(f)).toBe(code);
  });
});

it("checks a chat picked from a list the same way", () => {
  expect(() => checked({ source: "imessage", title: null, messages: [] })).toThrow(ImportError);
});
