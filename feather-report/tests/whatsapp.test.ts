import { describe, expect, it } from "vitest";
import { looksLikeWhatsApp, parseWhatsApp, titleFromFileName } from "@/engine/parse/whatsapp";
import { utc } from "./helpers";

const lrm = "\u200e";
const parse = (lines: string[], file = "") => parseWhatsApp(lines.join("\n"), file).messages;

describe("WhatsApp on iPhone", () => {
  const lines = [
    `[05/01/2026, 14:06:32] Quiz Team: ${lrm}Messages and calls are end-to-end encrypted. Only people in this chat can read them.`,
    `[05/01/2026, 14:06:40] Dev: evening all: who is in for Thursday`,
    `[05/01/2026, 14:07:02] ~ Marcie P: me`,
    `and Tobes`,
    ``,
    `probably`,
    `${lrm}[05/01/2026, 14:08:10] Dev: ${lrm}image omitted`,
    `${lrm}[05/01/2026, 14:08:15] Dev: look at this ${lrm}<attached: 00000012-PHOTO-2026-01-05-14-08-15.jpg>`,
    `[05/01/2026, 14:09:00] Marcie P: ${lrm}This message was deleted.`,
    `[05/01/2026, 14:09:30] Marcie P: ok fine ${lrm}<This message was edited>`,
    `[05/01/2026, 14:10:00] Dev: ${lrm}Missed voice call`,
    `[05/01/2026, 14:11:00] Dev: ${lrm}Dev changed the group name to “Quizteama”`,
    `[13/01/2026, 09:00:00] Dev: morning`,
  ];
  const messages = parse(lines);

  it("reads times, names and text", () => {
    expect(messages[0]).toEqual({
      at: utc("2026-01-05T14:06:40"),
      from: "Dev",
      text: "evening all: who is in for Thursday",
      kind: "text",
    });
    expect(messages.at(-1)!.at).toBe(utc("2026-01-13T09:00:00"));
  });
  it("joins messages with line breaks and drops the ~ on unsaved names", () => {
    expect(messages[1]).toMatchObject({ from: "Marcie P", text: "me\nand Tobes\n\nprobably" });
  });
  it("knows media, deleted, edited and missed calls apart", () => {
    expect(messages.slice(2, 7).map((m) => [m.kind, m.text])).toEqual([
      ["photo", ""],
      ["photo", "look at this"],
      ["deleted", ""],
      ["text", "ok fine"],
      ["missed", ""],
    ]);
  });
  it("knows what the app wrote from what people wrote, and keeps it", () => {
    expect(messages.some((m) => m.from === "Quiz Team")).toBe(false);
    expect(messages.some((m) => /changed the group/.test(m.text))).toBe(false);
    expect(messages.find((m) => m.kind === "missed")!.notices).toEqual([[utc("2026-01-05T14:11:00"), "Dev changed the group name to “Quizteama”"]]);
    // Everybody has this one.
    expect(JSON.stringify(messages)).not.toMatch(/end-to-end/);
  });
});

describe("WhatsApp on Android", () => {
  const messages = parse([
    `05/01/2026, 14:05 - Messages and calls are end-to-end encrypted. Tap to learn more.`,
    `05/01/2026, 14:05 - Ines created group "Quiz: the sequel"`,
    `05/01/2026, 14:06 - Ines: hello - is this on?`,
    `05/01/2026, 14:07 - Tobes: <Media omitted>`,
    `05/01/2026, 14:08 - Tobes: IMG-20260105-WA0003.jpg (file attached)`,
    `our table`,
    `05/01/2026, 14:09 - Ines: https://example.com/a?b=c: look`,
    `05/01/2026, 14:10 - Ines: PTT-20260105-WA0004.opus (file attached)`,
    `05/01/2026, 14:11 - Tobes: null`,
  ]);
  it("reads both speakers and keeps dashes and colons in the text", () => {
    expect(messages[0]).toMatchObject({ from: "Ines", text: "hello - is this on?" });
    expect(messages[3]).toMatchObject({ from: "Ines", text: "https://example.com/a?b=c: look" });
    expect(new Set(messages.map((m) => m.from))).toEqual(new Set(["Ines", "Tobes"]));
  });
  it("reads attachments with captions", () => {
    expect(messages[1].kind).toBe("media");
    expect(messages[2]).toMatchObject({ kind: "photo", text: "our table" });
    expect(messages[4].kind).toBe("voice");
  });
});

describe("what an Android export gives a name and a time and nothing else", () => {
  const messages = parse([
    `05/01/2026, 14:05 - Ines created group "Quiz: the sequel"`,
    `05/01/2026, 14:05 - Ines added you`,
    `05/01/2026, 14:06 - Ines: hello`,
    `06/01/2026, 06:30 - Tobes: `,
    `06/01/2026, 06:31 - Tobes:`,
    `06/01/2026, 06:40 - Ines: I'm up`,
    `06/01/2026, 09:00 - Tobes: `,
    `06/01/2026, 09:00 - Tobes: <Media omitted>`,
    `06/01/2026, 09:00 - Tobes: <Media omitted>`,
    `06/01/2026, 19:06 - Ines: that's it`,
    `06/01/2026, 19:06 - You blocked this person`,
    `06/01/2026, 19:08 - You unblocked this person`,
    `06/01/2026, 19:08 - Tobes: hello?`,
  ]);
  it("counts as a message, like any other", () => {
    expect(messages.map((m) => m.kind)).toEqual(["text", "empty", "empty", "text", "empty", "media", "media", "text", "text"]);
    expect(messages[1]).toEqual({ at: utc("2026-01-06T06:30"), from: "Tobes", text: "", kind: "empty" });
  });
  it("and what it wrote itself stays between the messages it came between", () => {
    expect(messages[0].notices).toEqual([
      [utc("2026-01-05T14:05"), `Ines created group "Quiz: the sequel"`],
      [utc("2026-01-05T14:05"), "Ines added you"],
    ]);
    expect(messages[7].notices!.map(([, text]) => text)).toEqual(["You blocked this person", "You unblocked this person"]);
    expect(messages.filter((m) => m.notices)).toHaveLength(2);
  });
});

it("keeps what was written under a photo that didn't come along", () => {
  const messages = parse([
    `05/01/2026, 14:07 - Tobes: <Media omitted>`,
    `our table, the good one`,
    `by the window`,
    `05.01.26, 14:08 - Ines: <Medien ausgeschlossen>`,
    `05.01.26, 14:09 - Ines: <Medien ausgeschlossen>`,
    `Tisch vier`,
    `05/01/2026, 14:10 - Tobes: <b>bold</b>`,
    `is not a photo`,
  ]);
  expect(messages.map((m) => [m.kind, m.text])).toEqual([
    ["media", "our table, the good one\nby the window"],
    ["media", ""],
    ["media", "Tisch vier"],
    ["text", "<b>bold</b>\nis not a photo"],
  ]);
});

describe("dates and clocks around the world", () => {
  it.each([
    ["US, narrow space before PM", `1/15/26, 2:06\u202fPM - Sam: hi`, "2026-01-15T14:06"],
    ["US iPhone", `[1/15/26, 12:06:09\u202fAM] Sam: hi`, "2026-01-15T00:06:09"],
    ["German", `15.01.26, 14:06 - Sam: hi`, "2026-01-15T14:06"],
    ["German iPhone", `[15.01.26, 14:06:09] Sam: hi`, "2026-01-15T14:06:09"],
    ["Spanish", `15/1/26, 2:06 p. m. - Sam: hi`, "2026-01-15T14:06"],
    ["Portuguese", `15/01/2026 14:06 - Sam: hi`, "2026-01-15T14:06"],
    ["French iPhone", `[15/01/2026 à 14:06:09] Sam: hi`, "2026-01-15T14:06:09"],
    ["Dutch", `15-01-2026 14:06 - Sam: hi`, "2026-01-15T14:06"],
    ["Italian dots", `[15/01/26, 14.06.09] Sam: hi`, "2026-01-15T14:06:09"],
    ["Korean", `2026. 1. 15. 오후 2:06, Sam : hi`.replace(", Sam : hi", " - Sam: hi"), "2026-01-15T14:06"],
    ["Chinese", `2026/1/15 下午2:06 - Sam: hi`, "2026-01-15T14:06"],
    ["Swedish", `2026-01-15 14:06 - Sam: hi`, "2026-01-15T14:06"],
    ["Arabic", `١٥‏/١‏/٢٠٢٦، ٢:٠٦ م - Sam: hi`, "2026-01-15T14:06"],
    ["Turkish", `15.01.2026 14:06 - Sam: hi`, "2026-01-15T14:06"],
  ])("%s", (_, line, iso) => {
    expect(parse([line, line])[0]).toMatchObject({ at: utc(iso), from: "Sam", text: "hi" });
  });

  it("works out 03/04 from the order messages came in", () => {
    const british = parse(["02/03/2026, 10:00 - A: x", "03/03/2026, 10:00 - B: y", "02/04/2026, 10:00 - A: z"]);
    expect(british.map((m) => new Date(m.at).getUTCMonth())).toEqual([2, 2, 3]);
    const american = parse(["3/2/26, 10:00 - A: x", "3/3/26, 10:00 - B: y", "4/2/26, 10:00 - A: z"]);
    expect(american.map((m) => new Date(m.at).getUTCMonth())).toEqual([2, 2, 3]);
  });
});

it("tells WhatsApp from other text", () => {
  expect(looksLikeWhatsApp("Dear Sam,\n\nIt was 14:06 - I remember: rain.\nBye")).toBe(false);
  expect(looksLikeWhatsApp("05/01/2026, 14:06 - A: x\n05/01/2026, 14:07 - B: y")).toBe(true);
});

it("takes the chat's name from the file name", () => {
  expect(titleFromFileName("WhatsApp Chat with Nora.txt")).toBe("Nora");
  expect(titleFromFileName("WhatsApp Chat - Quiz Team.zip")).toBe("Quiz Team");
  expect(titleFromFileName("WhatsApp-Chat mit Oma (2).txt")).toBe("Oma");
  expect(titleFromFileName("Discussion WhatsApp avec Léa.txt")).toBe("Léa");
  expect(titleFromFileName("_chat.txt")).toBeNull();
});
