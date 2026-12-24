import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { allAsks, FOLLOW_UP_IDS } from "@/engine/followups";
import { sampleDoc, sampleFollowUps, SAMPLES, sampleView } from "@/engine/samples";
import type { Features, ReportView } from "@/shared";
import { BackendProvider } from "@/ui/backend";
import { http } from "@/ui/http";
import { AskField } from "@/ui/Asks";
import { ChartView } from "@/ui/charts";
import { FollowUps } from "@/ui/FollowUps";
import { Gaps } from "@/ui/Gaps";
import { Faq, Privacy } from "@/ui/Info";
import { Landing } from "@/ui/Landing";
import { LongRead } from "@/ui/LongRead";
import { NavContext, type LinkProps, type Nav } from "@/ui/nav";
import { ReportScreen } from "@/ui/ReportScreen";
import { SampleScreen } from "@/ui/SampleScreen";
import { Held } from "@/ui/setup/People";
import { Setup } from "@/ui/setup/Setup";

/** Draws a page the way the server does, where there is no window to lean on. */
const nav: Nav = { Link: (props: LinkProps) => <a {...props} />, go: () => {}, anchor: () => "" };
const draw = (page: ReactNode) =>
  renderToString(
    <NavContext value={nav}>
      <BackendProvider backend={http}>{page}</BackendProvider>
    </NavContext>,
  )
    .replace(/<!-- -->/g, "")
    .replace(/&#x27;/g, "'");

const [love, quiz] = SAMPLES;
const doc = sampleDoc(love);
const features: Features = { ai: true, mail: true, keepDays: 7, keepHoursUnused: 48, local: false, long: { from: 23_000, part: 3500 } };
const view = (changes: Partial<ReportView> = {}): ReportView => ({
  id: "abc",
  chatIds: ["chat"],
  title: doc.title,
  status: "done",
  writer: "frank",
  about: null,
  asked: "",
  created: Date.UTC(2026, 11, 7),
  shared: false,
  counted: false,
  mine: true,
  kind: "love",
  chatGone: false,
  unsafe: false,
  doc: { ...doc, read: { parts: 1, missed: [] } },
  mutters: [],
  progress: null,
  problem: null,
  people: ["Nora", "Eli"],
  me: 0,
  chats: [],
  messageCount: 193,
  ...changes,
});
const report = (changes?: Partial<ReportView>) => draw(<ReportScreen id="abc" first={view(changes)} />);

describe("a report page, drawn on the server", () => {
  it("shows a finished report to its owner", () => {
    const html = report();
    expect(html).toContain(doc.title);
    expect(html).toContain("Only you can read this");
    expect(html).toContain("Make a link");
    expect(report({ shared: true })).toContain("Anyone with the link can read this");
  });

  it("gives a visitor the report and none of the buttons", () => {
    const html = report({ mine: false, shared: true, about: "question", asked: "Is it over?" });
    expect(html).toContain(doc.title);
    expect(html).toContain("Show Frank a chat");
    for (const secret of ["Is it over?", "Turn the link off", "Delete this report", "/chats/chat"]) expect(html).not.toContain(secret);
  });

  it("offers more afterwards, unless they said they don't feel safe", () => {
    expect(report()).toContain("What next?");
    expect(report()).toContain(`<bdi>${doc.next[0]}</bdi>`);
    const html = report({ about: "stay", asked: "Stay or go", unsafe: true });
    expect(html).toContain("If someone else uses this device");
    expect(html).toContain("Delete this report");
    for (const more of ["What next?", "Choose from all", doc.next[0]]) expect(html).not.toContain(more);
  });

  it("waits, mutters and fails", () => {
    expect(report({ status: "waiting", doc: null })).toContain("Frank is reading");
    const messages = [{ who: 1, at: Date.UTC(2026, 0, 5), text: "a".repeat(400), kind: "text" as const }];
    const html = report({ status: "writing", doc: null, mutters: [{ messages, note: "That isn't a sentence." }] });
    expect(html).toContain("That isn’t a sentence.");
    expect(html).not.toContain("a".repeat(200));
    expect(report({ status: "failed", doc: null, problem: "Frank can't get to his desk." })).toContain("Frank can’t get to his desk.");
    expect(report({ status: "failed", doc: null, problem: "No.", chatGone: true })).not.toContain("Try again");
  });
});

describe("how much of a chat was read", () => {
  const march = Date.UTC(2023, 2, 3);
  const long = { status: "writing", doc: null, messageCount: 48_213 } as const;

  it("shows how far the reading of a long chat has got", () => {
    const html = report({ ...long, progress: { read: 12_400, until: march } });
    expect(html).toContain('<progress value="12400" max="48213"');
    expect(html).toContain('12,400 of 48,213 messages read</b>, <span class="unbroken">up to 3 Mar 2023</span>');
    expect(html).toContain("Nothing is skipped");
    expect(html).toContain("Frank is reading");
    // One chat after another has no single date to have got to.
    expect(report({ ...long, chats: ["Eli", "Quiz"], progress: { read: 12_400, until: march } })).not.toContain("up to 3 Mar");
    expect(report({ ...long, progress: { read: 0, until: 0 } })).not.toContain("up to");
    const all = report({ ...long, progress: { read: 48_213, until: march } });
    expect(all).toContain("All 48,213 messages have been read");
    expect(all).toContain("Frank is writing");
    expect(report(long)).not.toContain("<progress");
  });

  it("says where a second try goes on", () => {
    const failed = { ...long, status: "failed", problem: "Too busy." } as const;
    expect(report({ ...failed, progress: { read: 12_400, until: march } })).toContain("12,400 of 48,213 messages had been read by then. Trying again goes on from there.");
    expect(report({ ...failed, progress: { read: 48_213, until: march } })).toContain("goes straight on to the writing");
    for (const nothing of [{ progress: null }, { progress: { read: 0, until: 0 } }, { progress: { read: 12_400, until: march }, chatGone: true }]) {
      expect(report({ ...failed, ...nothing })).not.toContain("had been read");
    }
  });

  it("claims all of it only when that is so", () => {
    expect(report()).toContain("Frank, on all 193 messages between Nora and Eli<");
    expect(report({ messageCount: 48_213, doc: { ...doc, read: { parts: 13, missed: [] } } })).toContain("Frank, on all 48,213 messages between Nora and Eli, read in 13 parts");
    expect(report({ counted: true, doc })).toContain("Counted, not read: 193 messages between Nora and Eli");
    // Still being written, so nobody knows yet.
    expect(report({ doc })).not.toContain("on all");
  });

  it("owns up to what wasn't read, and offers to read it again", () => {
    const missed = [
      { count: 3000, from: march, to: Date.UTC(2023, 4, 9) },
      { count: 213, from: Date.UTC(2024, 0, 1), to: Date.UTC(2024, 0, 9) },
    ];
    const some: Partial<ReportView> = { messageCount: 48_213, doc: { ...doc, read: { parts: 13, missed } } };
    const html = report(some);
    expect(html).toContain("Frank, on 45,000 of the 48,213 messages between Nora and Eli");
    expect(html).toContain("3,000 messages from 3 Mar 2023 to 9 May 2023 and 213 messages from 1 Jan 2024 to 9 Jan 2024");
    expect(html).toContain("Try all of it again");
    const old: Partial<ReportView> = { messageCount: 9120, doc };
    expect(report(old)).toContain("some messages may have been skipped");
    expect(report(old)).toContain("Have every message read");
    expect(report({ ...old, chatGone: true })).toContain("some messages may have been skipped");
    expect(report({ ...old, chatGone: true })).not.toContain("Have every message read");
    for (const fine of [{ messageCount: 900 }, { counted: true }, { mine: false }]) expect(report({ ...old, ...fine })).not.toContain("may have been skipped");
  });

  it("says beforehand what a long chat takes", () => {
    const say = (total: number, f: Partial<Features> = {}, several = false) => draw(<LongRead total={total} several={several} features={{ ...features, ...f }} />);
    expect(say(40_000)).toContain("This chat is too long to read in one go, so it’s read in about 12 parts. Every message of it is read.");
    expect(say(40_000)).not.toContain("Claude plan");
    expect(say(40_000, { local: true, long: { from: 4500, part: 4500 } }, true)).toContain("Together these chats are too long to read in one go, so they’re read in about 9 parts. Every message of them is read. That takes longer than a short chat and uses more of your Claude plan.");
    for (const nothing of [say(20_000), say(40_000, { ai: false }), draw(<LongRead total={40_000} />)]) expect(nothing).toBe("");
  });
});

describe("what a file seems to be missing", () => {
  const gaps = (props: Partial<Parameters<typeof Gaps>[0]>) => draw(<Gaps source="whatsapp" total={40_000} {...props} />);
  it("says what it is and how to get it", () => {
    expect(gaps({})).toBe("");
    expect(gaps({ cut: { why: "most", most: 40_000 } })).toContain("usually the latest 40,000 messages, and nothing before them. If you have an older export");
    expect(gaps({ total: 70_000, cut: { why: "most", most: 40_000 } })).toContain("If you have an even older one, add that too.");
    expect(gaps({ total: 9990, cut: { why: "most", most: 10_000 } })).toContain("export the chat again that way");
    expect(gaps({ source: "instagram", cut: { why: "year" } })).toContain("All time");
    const files = (here: number[], full = false) => gaps({ source: "instagram", cut: { why: "part", here: here.map((n) => [n, 1, 2]), full } });
    expect(files([1, 3])).toContain("<b>message_2.json</b> wasn’t there");
    expect(files([1], true)).toContain("<b>message_2.json</b> wasn’t there");
    expect(files([2, 4])).toContain("these weren’t there: <b>message_1.json</b> and <b>message_3.json</b>. Add them");
    expect(files([1, 9])).toContain("<b>message_2.json</b>, <b>message_3.json</b>, <b>message_4.json</b>, <b>message_5.json</b> and 3 more. Add them");
    const holes = [2019, 2020, 2021, 2022, 2023].map((y): [number, number] => [Date.UTC(y, 0, 1), Date.UTC(y, 5, 1)]);
    expect(gaps({ holes: holes.slice(0, 1) })).toContain("Nothing is here from 1 Jan 2019 to 1 Jun 2019.");
    expect(gaps({ holes })).toContain("from 1 Jan 2021 to 1 Jun 2021, or from 2 other stretches");
  });

  it("is shown with what was found, before anything is sent", () => {
    const at = (y: number) => ({ from: "Eli", at: Date.UTC(y, 0, 1), text: "hi", kind: "text" as const });
    const parsed = { source: "whatsapp" as const, title: "Eli", me: undefined, messages: [at(2019), at(2024)] };
    const held = (props: Partial<Parameters<typeof Held>[0]> = {}) => draw(<Held parsed={parsed} leftOut={[]} onMore={() => {}} {...props} />);
    expect(held()).toContain("<b>2 messages</b>, 1 Jan 2019 to 1 Jan 2024");
    expect(held()).toContain('class="text-btn">Add more of this chat');
    expect(held({ parsed: { ...parsed, cut: { why: "most", most: 40_000 } } })).toContain('class="btn small">Add more of this chat');
    expect(held({ leftOut: ["notes.txt"] })).toContain("No chat could be read in notes.txt, so that was left out.");
    expect(held({ leftOut: ["a.txt", "b.txt"] })).toContain("in a.txt and b.txt, so those were left out");
    expect(held({ onMore: undefined })).not.toContain("Add more of this chat");
  });
});

describe("a question before a report", () => {
  const two = [
    { id: 0, name: "Nora", aliases: [] },
    { id: 1, name: "Eli", aliases: [] },
  ];
  const ask = (id: string, picks: string[]) =>
    draw(
      <AskField
        ask={allAsks("stay", { kind: "love", other: "Eli", reported: true }).find((a) => a.id === id)!}
        value={{ picks, words: "" }}
        pickable={{ people: two, me: 0, chats: [] }}
        onChange={() => {}}
      />,
    );

  it("says where to get help only to someone who needs it", () => {
    for (const fine of [[], ["Yes"], ["I’d rather not say"]]) expect(ask("safe", fine)).not.toContain("findahelpline");
    for (const not of ["No", "Not always"]) expect(ask("safe", [not])).toContain('<a href="https://findahelpline.com" rel="noreferrer">findahelpline.com</a> lists them by country.');
  });
});

describe("the other pages, drawn on the server", () => {
  it("say what this copy of the site really does", () => {
    const front = (f: Partial<Features>) => draw(<Landing features={{ ...features, ...f }} excerpt={{ doc: sampleDoc(quiz), people: ["Dev", "Ines"], messages: 143, date: 0 }} />);
    expect(front({})).toContain("Free, and there’s no account to make.");
    expect(front({})).toContain("Frank, on 143 made-up messages between Dev and Ines");
    expect(front({ ai: false })).toContain("No AI is connected");
    expect(front({ keepDays: 3, keepHoursUnused: 24 })).toContain("deleted 3 days after your last report, or after 24 hours");
    expect(draw(<Privacy features={features} />)).toContain("Your email address, if you leave one");
    expect(draw(<Privacy features={{ ...features, ai: false, mail: false }} />)).not.toContain("Your email address");
    expect(draw(<Faq features={features} />)).toContain("Every report is free and whole");
  });

  it("promise that all of a chat is read, and nowhere that it isn't", () => {
    for (const f of [features, { ...features, mail: false, local: true }]) {
      expect(draw(<Faq features={f} />)).toContain("Every message in the file is read");
      expect(draw(<Privacy features={f} />)).toMatch(/A very long chat (is sent|goes) in several parts/);
      expect(draw(<Privacy features={f} />)).toContain("never longer than the messages");
      for (const page of [<Faq key="faq" features={f} />, <Privacy key="privacy" features={f} />]) expect(draw(page)).not.toMatch(/sent in part\b|don’t fit|liveliest/);
    }
    expect(draw(<Privacy features={{ ...features, ai: false }} />)).not.toContain("notes Claude takes");
  });

  it("say something else in the preview, which has no server", () => {
    const f = { ...features, mail: false, local: true };
    const front = draw(<Landing features={f} excerpt={{ doc, people: [], messages: 1, date: 0 }} />);
    const privacy = draw(<Privacy features={f} />);
    expect(front).toContain("through your own Claude account");
    expect(draw(<Landing features={{ ...f, ai: false }} excerpt={{ doc, people: [], messages: 1, date: 0 }} />)).toContain("Your messages stay in this browser.");
    expect(privacy).toContain("no server behind this page");
    expect(draw(<Privacy features={{ ...f, ai: false }} />)).toContain("your messages go no further");
    expect(draw(<Faq features={f} />)).toContain("counts towards your plan’s limits");
    for (const page of [front, privacy]) expect(page).not.toMatch(/encrypted|cookie|30 days|turn on its link|Make a link/i);
  });

  it("keep the reader in a chart of a big group", () => {
    const people = Array.from({ length: 14 }, (_, id) => ({ id, name: id === 3 ? "+44 7700 900123" : `Person ${id}` }));
    const rows = people.map(({ id }) => ({ who: id, value: 100 - id }));
    const chart = (me: number) => draw(<ChartView chart={{ kind: "balance", total: rows.reduce((n, r) => n + r.value, 0), rows }} cast={{ people, me }} />).split("<details")[0];
    expect(chart(13)).toContain("Person 13 (you)");
    expect(chart(13)).toContain("6 others");
    expect(chart(13)).not.toContain("Person 7<");
    expect(chart(0)).toContain("Person 7<");
    expect(chart(0)).toContain("6 others");
    expect(chart(0)).toContain('class="bar-name number"');
  });

  it("show every follow-up, with the questions it asks", () => {
    const [front, all] = [draw(<Landing features={features} excerpt={{ doc, people: [], messages: 1, date: 0 }} />), draw(<FollowUps samples={sampleFollowUps()} />)];
    const scene = { kind: "love", other: "Sam", reported: true } as const;
    for (const id of FOLLOW_UP_IDS) {
      expect(front).toContain(`href="/follow-ups#${id}"`);
      expect(all).toContain(`id="${id}"`);
      for (const ask of allAsks(id, scene)) if (ask.id !== "off") expect(all).toContain(ask.question);
    }
    expect(all).toContain("Yes; sometimes; or no, I’m curious.");
    expect(all).toContain("You, Sam or about the same.");
    expect(all).toContain("Up to three: plans, time, money, slow answers, other people, things at home, how something was said or we don’t. Or in your own words.");
    for (const page of [front, all]) expect(page).not.toMatch(/unlock|premium|upgrade|subscri/i);
  });

  it("open the setup where the address says", () => {
    expect(draw(<Setup />)).toContain("What kind of chat is it?");
    expect(draw(<Setup kind="family" />)).toContain("Where is it?");
  });

  it("show the samples whole, with whatever was asked first", () => {
    const by = new Set<string>();
    for (const sample of SAMPLES) {
      for (const about of [null, ...sample.more.map((m) => m.about)]) {
        const view = sampleView(sample.slug, about)!;
        const html = draw(<SampleScreen {...view} />);
        expect(html).toContain(view.doc.title);
        expect(html).toContain("The people and the chat are made up.");
        for (const a of view.answers) expect(html).toContain(a.question);
        for (const r of view.rest) expect(html).toContain(`href="/samples/${sample.slug}${r.about ? `/${r.about}` : ""}"`);
        by.add(view.writer);
      }
    }
    expect([...by].sort()).toEqual(["bruce", "frank", "margot"]);
    expect(sampleView("nora-and-eli", "nonsense")).toBeNull();
    expect(sampleView("nobody")).toBeNull();
    expect(draw(<FollowUps samples={sampleFollowUps()} />)).toContain("Read one by Margot");
  });
});
