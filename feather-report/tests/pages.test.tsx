import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { sampleChat, sampleDoc, SAMPLES } from "@/engine/samples";
import type { Features, ReportView } from "@/shared";
import { BackendProvider } from "@/ui/backend";
import { http } from "@/ui/http";
import { Faq, Privacy } from "@/ui/Info";
import { Landing } from "@/ui/Landing";
import { NavContext, type LinkProps, type Nav } from "@/ui/nav";
import { ReportScreen } from "@/ui/ReportScreen";
import { SampleScreen } from "@/ui/SampleScreen";
import { Setup } from "@/ui/setup/Setup";

/** Draws a page the way the server does, where there is no window to lean on. */
const nav: Nav = { Link: (props: LinkProps) => <a {...props} />, go: () => {} };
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
const features: Features = { ai: true, mail: true, keepDays: 7, keepHoursUnused: 48 };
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
  doc,
  mutters: [],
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

describe("the other pages, drawn on the server", () => {
  it("say what this copy of the site really does", () => {
    const front = (f: Partial<Features>) => draw(<Landing features={{ ...features, ...f }} excerpt={sampleDoc(quiz)} />);
    expect(front({})).toContain("Free, and there’s no account to make.");
    expect(front({ ai: false })).toContain("No AI is connected");
    expect(front({ keepDays: 3, keepHoursUnused: 24 })).toContain("deleted 3 days after your last report, or after 24 hours");
    expect(draw(<Privacy features={features} />)).toContain("Your email address, if you leave one");
    expect(draw(<Privacy features={{ ...features, ai: false, mail: false }} />)).not.toContain("Your email address");
    expect(draw(<Faq features={features} />)).toContain("Every report is free and whole");
  });

  it("open the setup where the address says", () => {
    expect(draw(<Setup />)).toContain("What kind of chat is it?");
    expect(draw(<Setup kind="family" />)).toContain("Where is it?");
  });

  it("show the samples whole", () => {
    for (const sample of SAMPLES) {
      const html = draw(
        <SampleScreen slug={sample.slug} writer={sample.writer} doc={sampleDoc(sample)} chat={sampleChat(sample)} other={{ slug: "x", title: "y", teaser: "z" }} />,
      );
      expect(html).toContain(sampleDoc(sample).title);
      expect(html).toContain("The people and the chat are made up.");
    }
  });
});
