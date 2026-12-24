import { describe, expect, it } from "vitest";
import { gather } from "@/engine/material";
import { NO_PAST, type Notes, type Order, type Prompt } from "@/engine/prompts";
import { choose, divide, marksIn, readAll, type Progress, type Reader } from "@/engine/reading";
import { bytesIn, tokensIn, transcript } from "@/engine/transcript";
import type { Chat, Message } from "@/engine/types";
import { longChat } from "./helpers";

const order: Order = { writer: "frank", language: "English" };

/** Numbers of the messages in a prompt, in the order they come in. */
const numbersIn = (text: string) => [...text.matchAll(/^#(\d+) /gm)].map((m) => Number(m[1]));
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** Reads like the preview does, with notes that say which messages they are about. */
function reader(changes: Partial<Reader> = {}) {
  const asked: Prompt[] = [];
  const kept: { notes: Notes[]; progress: Progress }[] = [];
  let running = 0;
  let most = 0;
  const it: Reader = {
    size: bytesIn,
    whole: 250_000,
    part: 250_000,
    desk: 250_000,
    word: 6.5,
    atOnce: 2,
    read: async (prompt) => {
      asked.push(prompt);
      most = Math.max(most, ++running);
      await new Promise((done) => setTimeout(done, 1));
      running--;
      const seen = numbersIn(prompt.user);
      const middle = seen[Math.floor(seen.length / 2)];
      return `Notes on #${seen[0]} to #${seen[seen.length - 1]}.\n\n[[${middle}-${middle + 3} | the middle]]\n[[${seen[2]} | near the start]]\n[[999999999 | nowhere]]`;
    },
    declined: (e) => e === "declined",
    keep: async (notes, progress) => {
      kept.push({ notes: [...notes], progress });
    },
    ...changes,
  };
  return { it, asked, kept, most: () => most };
}

describe("measuring text", () => {
  it("counts bytes as they are sent", () => {
    for (const text of ["plain", "café ñ", "안녕하세요", "ok 😂👍🏽 fine", "👩‍👩‍👧", "a\ud83d", ""]) {
      expect(bytesIn(text)).toBe(new TextEncoder().encode(text).length);
    }
  });
  it("counts tokens on the high side", () => {
    // Counted with two public tokenizers. A chat takes far more tokens than its length suggests.
    expect(tokensIn("#1042 21:14 Nora: are you coming or not\n")).toBeGreaterThanOrEqual(14);
    expect(tokensIn("#1043 Eli: 😂😂😂\n")).toBeGreaterThanOrEqual(12);
    expect(tokensIn("오늘 저녁에 뭐 먹을까")).toBeGreaterThanOrEqual(9);
  });
});

describe("dividing a long chat", () => {
  const chat = longChat(30_000);

  it("puts every message in exactly one part, and lets nothing get too big", () => {
    const parts = divide([{ chat, from: 0 }], 100_000, bytesIn);
    expect(parts[0][0]).toBe(0);
    expect(parts[parts.length - 1][1]).toBe(30_000);
    parts.slice(1).forEach(([from], i) => expect(from).toBe(parts[i][1]));
    const sizes = parts.map((span) => bytesIn(transcript(chat, [span])));
    for (const size of sizes) expect(size).toBeLessThan(100_200);
    // About the same size, so none of them is rushed and none is a waste.
    expect(Math.min(...sizes)).toBeGreaterThan(Math.max(...sizes) * 0.8);
  });

  it("stops where it was quiet", () => {
    const parts = divide([{ chat, from: 0 }], 100_000, bytesIn);
    const pause = (i: number) => chat.messages[i].at - chat.messages[i - 1].at;
    const usual = chat.messages.slice(1).reduce((n, _, i) => n + pause(i + 1), 0) / chat.messages.length;
    for (const [from] of parts.slice(1)) expect(pause(from)).toBeGreaterThan(usual * 5);
  });

  it("copes with one enormous message", () => {
    const big: Chat = { ...chat, messages: chat.messages.slice(0, 900).map((m, i) => (i === 400 ? { ...m, text: "long ".repeat(30_000) } : m)) };
    const parts = divide([{ chat: big, from: 0 }], 100_000, bytesIn);
    expect(parts.flatMap(([from, to]) => upTo(to - from).map((n) => from + n))).toEqual(upTo(900));
  });
});

describe("reading everything", () => {
  it("does it in one go when it fits", async () => {
    const { it: r, asked } = reader();
    const material = gather([longChat(2000)]);
    const { prompt, read } = await readAll(material, order, NO_PAST, r);
    expect(asked).toHaveLength(0);
    expect(read).toEqual({ parts: 1, missed: [] });
    expect(numbersIn(prompt.user)).toEqual(upTo(2000));
    expect(prompt.user).toContain("You have the whole chat, 2,000 messages.");
  });

  it("reads a long chat in parts, every message once and none cut short", async () => {
    const chat = longChat(30_000);
    chat.messages[17_000].text = `This one is long. ${"And on it goes. ".repeat(400)}The end of it.`;
    const { it: r, asked, kept, most } = reader();
    const { prompt, read } = await readAll(gather([chat]), order, NO_PAST, r);

    expect(asked.flatMap((p) => numbersIn(p.user))).toEqual(upTo(30_000));
    expect(asked.some((p) => p.user.includes("And on it goes. The end of it."))).toBe(true);
    expect(asked.length).toBeGreaterThan(5);
    for (const p of [...asked, prompt]) expect(bytesIn(`${p.system}\n\n${p.user}`)).toBeLessThan(250_000);
    expect(read).toEqual({ parts: asked.length, missed: [] });
    expect(most()).toBe(2);
    expect(kept[0].progress).toEqual({ read: 0, until: 0 });
    expect(kept[kept.length - 1].progress).toEqual({ read: 30_000, until: chat.messages[29_999].at });

    // The writer has all the notes, in order, and can see how it began, what was marked and what came last.
    asked.forEach((_, i) => expect(prompt.user).toContain(`<notes part="${i + 1}" `));
    const seen = numbersIn(prompt.user);
    expect(seen.slice(0, 40)).toEqual(upTo(40));
    expect(seen.slice(-400)).toEqual(upTo(30_000).slice(-400));
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    expect(new Set(seen).size).toBe(seen.length);
    for (const p of asked) {
      const own = numbersIn(p.user);
      expect(seen).toContain(own[Math.floor(own.length / 2)]);
      expect(seen).toContain(own[2]);
    }
    expect(prompt.user).toContain("from the first message to the last, 30,000 in all");
  });

  it("reads several chats together, all of each", async () => {
    const chats = [longChat(9000, 1), longChat(60, 2), longChat(6000, 3)];
    const { it: r, asked } = reader();
    const material = gather(chats);
    const { prompt } = await readAll(material, { ...order, about: "across", answers: [] }, NO_PAST, r);
    expect(asked.flatMap((p) => numbersIn(p.user))).toEqual(upTo(15_060));
    for (const p of asked) expect(p.user.match(/<chat number=/g)!.length).toBe(p.user.match(/<\/chat>/g)!.length);
    const seen = numbersIn(prompt.user);
    // The last messages of each chat are there, and all of the short one.
    for (const n of [9000, ...upTo(60).map((i) => 9000 + i), 15_060]) expect(seen).toContain(n);
  });

  it("goes on where it stopped", async () => {
    const material = gather([longChat(30_000)]);
    let calls = 0;
    const first = reader({
      read: async (prompt) => {
        if (++calls === 5) throw new Error("no connection");
        return `Notes on #${numbersIn(prompt.user)[0]}.`;
      },
    });
    await expect(readAll(material, order, NO_PAST, first.it)).rejects.toThrow("no connection");
    const saved = first.kept[first.kept.length - 1];
    // Whatever was being read at the same time was finished and saved.
    expect(saved.notes.length).toBeGreaterThanOrEqual(4);

    const second = reader();
    const { read } = await readAll(material, order, NO_PAST, second.it, saved.notes);
    expect(second.asked).toHaveLength(read.parts - saved.notes.length);
    expect(second.kept[0].progress.read).toBe(saved.progress.read);
    const done = [...saved.notes.flatMap((n) => upTo(n.to - n.from).map((k) => n.from + k)), ...second.asked.flatMap((p) => numbersIn(p.user))];
    expect(done.sort((a, b) => a - b)).toEqual(upTo(30_000));
  });

  it("doesn't mistake old notes for notes on a chat that has changed", async () => {
    const chat = longChat(30_000);
    const first = reader();
    await readAll(gather([chat]), order, NO_PAST, first.it);
    const notes = first.kept[first.kept.length - 1].notes;
    const changed = { ...chat, messages: chat.messages.map((m, i): Message => (i === 20_000 ? { ...m, text: "something else" } : m)) };
    const second = reader();
    await readAll(gather([changed]), order, NO_PAST, second.it, notes);
    expect(second.asked).toHaveLength(1);
    expect(numbersIn(second.asked[0].user)).toContain(20_001);
  });

  it("says which part was declined, reads the rest, and gives that part another chance", async () => {
    const chat = longChat(30_000);
    const picky = (from: number, to: number) =>
      reader({
        read: async (prompt) => {
          if (numbersIn(prompt.user).some((n) => n >= from && n <= to)) throw "declined";
          return "Notes.";
        },
      });
    const one = picky(12_000, 12_000);
    const { prompt, read } = await readAll(gather([chat]), order, NO_PAST, one.it);
    expect(read.missed).toHaveLength(1);
    expect(read.missed[0].from).toBeLessThanOrEqual(chat.messages[11_999].at);
    expect(read.missed[0].to).toBeGreaterThanOrEqual(chat.messages[11_999].at);
    expect(prompt.user).toContain("What you could not read is #");
    expect(prompt.user).toContain("(You could not read this part.)");

    const again = reader();
    const better = await readAll(gather([chat]), order, NO_PAST, again.it, one.kept[one.kept.length - 1].notes);
    expect(again.asked).toHaveLength(1);
    expect(better.read.missed).toEqual([]);

    await expect(readAll(gather([chat]), order, NO_PAST, picky(1, 30_000).it)).rejects.toBe("declined");
  });

  it("still fits when the notes are far too long", async () => {
    const { it: r } = reader({ read: async () => "They wrote about the cat again. ".repeat(3000) });
    const { prompt } = await readAll(gather([longChat(30_000)]), order, NO_PAST, r);
    expect(bytesIn(`${prompt.system}\n\n${prompt.user}`)).toBeLessThan(250_000);
    expect(numbersIn(prompt.user).length).toBeGreaterThan(300);
  });
});

describe("passages marked in notes", () => {
  const notes = (text: string): Notes => ({ from: 100, to: 200, key: "", text });
  it("are read in any of the ways people write them", () => {
    expect(marksIn(notes("[[101-104 | a]] and [[ #150 – #152 | b ]]\n[[160]]\n[[170 “their words” | c]]\n[[199-240 | runs over]]"))).toEqual([
      [100, 104],
      [149, 152],
      [159, 160],
      [169, 170],
      [198, 200],
    ]);
  });
  it("are left out when they point somewhere else", () => {
    expect(marksIn(notes("[[1-4 | before]] [[201 | after]] [[120-110 | backwards]] [[stat | 3 | x]]"))).toEqual([]);
    expect(marksIn({ ...notes(""), text: null })).toEqual([]);
  });
  it("are never longer than a quotation can be", () => {
    expect(marksIn(notes("[[101-190 | everything]]"))).toEqual([[100, 112]]);
  });
  it("share the room fairly", () => {
    const material = gather([longChat(3000)]);
    const part = (from: number, to: number): Notes => ({
      from,
      to,
      key: "",
      text: upTo(40).map((k) => `[[${from + k * 20}-${from + k * 20 + 7} | x]]`).join("\n"),
    });
    const spans = choose(material.parts, [part(0, 1000), part(1000, 2000), part(2000, 3000)], 20_000, bytesIn);
    const middles = spans.filter(([from, to]) => to - from === 8);
    const inPart = (k: number) => middles.filter(([from]) => Math.floor(from / 1000) === k).length;
    expect(Math.abs(inPart(0) - inPart(1))).toBeLessThanOrEqual(1);
    expect(inPart(0)).toBeGreaterThan(3);
  });
});
