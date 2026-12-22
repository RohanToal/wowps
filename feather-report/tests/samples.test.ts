import { describe, expect, it } from "vitest";
import { countedReport } from "@/engine/count";
import { assemble } from "@/engine/markup";
import { findMoments } from "@/engine/moments";
import { mutterPrompt, reportPrompt } from "@/engine/prompts";
import { SAMPLES, sampleChat } from "@/engine/samples";
import { roughTokens, transcribe } from "@/engine/select";
import { facts, measure } from "@/engine/stats";

describe.each(SAMPLES.map((s) => [s.slug, s] as const))("%s", (_, sample) => {
  const chat = sampleChat(sample);
  const stats = measure(chat);
  const source = { chat, stats, facts: facts(chat, stats) };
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

  it("gets a numbers-only report that holds up too", () => {
    const raw = countedReport(chat, stats);
    expect(raw).not.toMatch(/undefined|NaN|null/);
    expect(placed(raw)).toBe(marks(raw));
  });

  it("gives the writer everyone's name, the counts and the messages", () => {
    const prompt = reportPrompt(chat, source.facts, transcribe(chat, 50_000), { writer: "frank", language: "English" });
    for (const p of chat.people) expect(prompt.user).toContain(p.name);
    expect(prompt.user).toContain(`#${chat.messages.length} `);
    expect(prompt.user).toContain(source.facts[0]);
    expect(prompt.user).not.toContain("too long to give you whole");
    expect(roughTokens(prompt.system)).toBeLessThan(3000);
  });

  it("finds moments to mutter about", () => {
    const moments = findMoments(chat, stats);
    expect(moments.length).toBeGreaterThanOrEqual(4);
    const prompt = mutterPrompt(chat, moments, { writer: "frank", language: "English" });
    expect(prompt.user.match(/<moment /g)).toHaveLength(moments.length);
  });
});
