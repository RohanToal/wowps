import { describe, expect, it } from "vitest";
import { countedReport } from "@/engine/count";
import { assemble, pieceOf } from "@/engine/markup";
import { gather } from "@/engine/material";
import { momentsIn } from "@/engine/moments";
import { mutterPrompt, NO_PAST, reportPrompt } from "@/engine/prompts";
import { sampleAnswers, sampleChat, sampleDoc, SAMPLES } from "@/engine/samples";
import { tokensIn } from "@/engine/transcript";

describe.each(SAMPLES.map((s) => [s.slug, s] as const))("%s", (_, sample) => {
  const chat = sampleChat(sample);
  const source = gather([chat]);
  const order = { writer: "frank", language: "English" } as const;
  const marks = (raw: string) => raw.match(/^\[\[.+\]\]$/gm)!.length;
  const placed = (raw: string) =>
    assemble(raw, source).blocks.filter((b) => !["heading", "text", "list"].includes(b.type)).length;

  it("has a report where every quote, number and card holds up", () => {
    expect(placed(sample.report)).toBe(marks(sample.report));
    const doc = assemble(sample.report, source);
    expect(doc.title).toBeTruthy();
    expect(doc.dek).toBeTruthy();
    expect(doc.next).toHaveLength(3);
    expect(sample.report).not.toContain("—");
  });

  it.each(sample.more.map((m) => [m.about, m] as const))("has a %s report that holds up too", (about, more) => {
    expect(placed(more.report)).toBe(marks(more.report));
    const doc = sampleDoc(sample, about);
    expect(doc.title.length).toBeGreaterThan(10);
    expect(doc.title.length).toBeLessThanOrEqual(60);
    expect(doc.dek).toBeTruthy();
    expect(doc.next).toHaveLength(3);
    expect(more.report).not.toContain("—");
    // Every answer is one the form would really take.
    const answers = sampleAnswers(sample, about);
    expect(answers.map((a) => a.ask).sort()).toEqual(more.told.map((t) => t.ask).sort());
    for (const t of more.told) {
      const given = answers.find((a) => a.ask === t.ask)!;
      expect(given.picks).toEqual(t.picks ?? []);
      expect(given.words).toBe(t.words ?? "");
    }
  });

  it("quotes only words that are in the message it takes them from", () => {
    const picked = [sample.report, ...sample.more.map((m) => m.report)].flatMap((raw) => [...raw.matchAll(/^\[\[(\d+) "(.+)"[^"]*\]\]$/gm)]);
    for (const [, number, words] of picked) expect(pieceOf(chat.messages[Number(number) - 1].text, words), words).toBeTruthy();
  });

  it("gets a numbers-only report that holds up too", () => {
    const raw = countedReport(source, order);
    expect(raw).not.toMatch(/undefined|NaN|null/);
    expect(placed(raw)).toBe(marks(raw));
  });

  it("gives the writer everyone's name, the counts and the messages", () => {
    const prompt = reportPrompt(source, order, NO_PAST);
    for (const p of chat.people) expect(prompt.user).toContain(p.name);
    expect(prompt.user).toContain(`#${chat.messages.length} `);
    expect(prompt.user).toContain(source.facts[0]);
    expect(prompt.user).toContain(`You have the whole chat, ${chat.messages.length} messages.`);
    expect(prompt.user).toContain("Write 700 to 1,100 words");
    expect(tokensIn(prompt.system)).toBeLessThan(4000);
  });

  it("finds moments to mutter about", () => {
    const moments = momentsIn(source);
    expect(moments.length).toBeGreaterThanOrEqual(4);
    const prompt = mutterPrompt(chat, moments, order);
    expect(prompt.user.match(/<moment /g)).toHaveLength(moments.length);
  });
});
