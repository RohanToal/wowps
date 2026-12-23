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
import { Faq, Privacy } from "@/ui/Info";
import { Landing } from "@/ui/Landing";
import { NavContext, type LinkProps, type Nav } from "@/ui/nav";
import { ReportScreen } from "@/ui/ReportScreen";
import { SampleScreen } from "@/ui/SampleScreen";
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
