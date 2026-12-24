"use client";

import type { ReactNode } from "react";
import { BRAND } from "../brand";
import { FOLLOW_UP_IDS, MOST_CHATS } from "../engine/followups";
import type { Features } from "../shared";
import { useNav } from "./nav";
import { Page } from "./Shell";

const span = (hours: number) => (hours > 48 && hours % 24 === 0 ? `${hours / 24} days` : `${hours} hours`);
const days = (n: number) => (n === 1 ? "a day" : `${n} days`);

function Contact({ children }: { children: string }) {
  return BRAND.contact ? <a href={`mailto:${BRAND.contact}`}>{children}</a> : null;
}

function Deleting() {
  const { Link } = useNav();
  return (
    <>
      <h2>Deleting things</h2>
      <p>
        Every chat and every report has its own delete button, and <Link href="/chats">Your chats</Link> has one that deletes everything at once.
        It happens straight away. Deleting a chat also deletes every report that was written from it, including any that read it together with your
        other chats.
      </p>
    </>
  );
}

/** For the preview, where nothing is kept anywhere but in the browser. */
function LocalPrivacy({ features: f }: { features: Features }) {
  return (
    <Page className="narrow prose">
      <h1>Privacy</h1>
      <p className="lead">This preview runs inside one page. Your chats stay in this browser, and you can delete all of it yourself.</p>

      <h2>Where things are kept</h2>
      <p>
        When you choose a file, your browser opens it on your device. Photos, videos and voice notes are left out, and so are other conversations
        in the same file. The names, times and text of the chat you picked are saved in this browser, with your answers and your reports. There’s
        no server behind this page for them to go to.
      </p>

      <h2>Who reads it</h2>
      {f.ai ? (
        <p>
          Claude, an AI model made by Anthropic, through your own Claude account and under the terms that go with it. Nothing is sent until you
          order a report. Then every message goes along, with what you’ve told the writer and, for a follow-up, the last few reports on the same
          chat, so the new one doesn’t repeat them. A very long chat is sent in several parts. The notes Claude takes on each part stay in this
          browser until the report is finished, and never longer than the messages.
        </p>
      ) : (
        <p>Nobody. Claude can’t be asked from here, so reports are made by counting, and your messages go no further.</p>
      )}

      <h2>How long it’s kept</h2>
      <p>
        Messages are deleted {days(f.keepDays)} after your last report, or {span(f.keepHoursUnused)} after you add them if you never ask for one, as
        soon as this page is opened after that. Reports are kept until you delete them. Clearing this browser’s data removes everything.
      </p>

      <h2>Who can open a report</h2>
      <p>Only someone using this browser. The preview can’t make links to share, but you can copy a report as text.</p>

      <Deleting />

      <h2>The other people in the chat</h2>
      <p>They didn’t ask for this. Only add a chat you’re part of, and think about them before you share what comes out.</p>
    </Page>
  );
}

export function Privacy({ features: f }: { features: Features }) {
  if (f.local) return <LocalPrivacy features={f} />;
  return (
    <Page className="narrow prose">
      <h1>Privacy</h1>
      <p className="lead">We keep as little as possible for as short as possible, and you can delete all of it yourself.</p>

      <h2>What gets sent</h2>
      <p>
        When you choose a file, your browser opens it on your device. Photos, videos and voice notes are never sent, and neither are other
        conversations in the same file. When you press the last button, the names, times and text of the chat you picked are sent to this
        site, along with anything you wrote for Frank to know. When you order a follow-up, so are your answers to its questions.
      </p>

      <h2>Who reads it</h2>
      {f.ai ? (
        <p>
          Claude, an AI model made by Anthropic. For every report, all of the chat goes to Anthropic’s API, along with what you’ve told the writer
          and, for a follow-up, the last few reports on the same chat, so the new one doesn’t repeat them. A very long chat goes in several
          parts. Anthropic{" "}
          <a href="https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data">deletes what it’s sent within 30 days</a>{" "}
          and doesn’t train its models on it.
        </p>
      ) : (
        <p>Nobody, on this copy of the site. No AI is connected to it, so reports are made by counting, and your messages go no further.</p>
      )}
      <p>We don’t use chats for anything else.</p>

      <h2>How long it’s kept</h2>
      <ul className="points">
        <li>
          Messages are stored encrypted and deleted {days(f.keepDays)} after your last report, or {span(f.keepHoursUnused)} after you upload them if
          you never ask for one.
        </li>
        {f.ai && <li>The notes Claude takes while it reads a very long chat are stored encrypted until the report is finished, and never longer than the messages.</li>}
        <li>Reports are kept until you delete them, encrypted too, and so are the answers you gave for them. A report contains the messages it quotes.</li>
        {f.mail && <li>Your email address, if you leave one, is kept until you delete everything. It’s used for sign-in codes and to tell you a report is done.</li>}
      </ul>

      <h2>Who can open a report</h2>
      <p>
        Only you, in the browser you ordered it from{f.mail && " or signed in with your email"}. If you make a link, anyone who has it can read that report
        and nothing else. They aren’t shown what you asked for or how you answered the questions, but the report may mention it, so read it through
        first. Turn the link off and it stops working.
      </p>

      <Deleting />

      <h2>Cookies</h2>
      <p>
        One, called “feather”. It’s how the site knows which chats are yours. If you clear it without having left an email, nobody can find your
        chats again, us included. There’s no advertising and no tracking.
      </p>

      <h2>The other people in the chat</h2>
      <p>
        They didn’t ask for this. Only upload a chat you’re part of, and think about them before you share what comes out. If someone has shared a
        report with your words in it, ask them to turn the link off or delete it. <Contact>Or write to us and we will.</Contact>
      </p>
    </Page>
  );
}

function Question({ ask, children }: { ask: string; children: ReactNode }) {
  return (
    <details className="question">
      <summary>
        <h2>{ask}</h2>
      </summary>
      {children}
    </details>
  );
}

export function Faq({ features: f }: { features: Features }) {
  const { Link } = useNav();
  return (
    <Page className="narrow prose">
      <h1>Questions</h1>
      <Question ask="Is Frank a real pigeon?">
        <p>
          No. Frank, Margot and Bruce are characters. The reading and writing is done by Claude, an AI model made by Anthropic. It’s good at
          spotting patterns and it wasn’t there, so it can miss a joke, a phone call or the point. Treat a report as one opinion from someone who
          only saw the messages.
        </p>
      </Question>
      {!f.ai && (
        <Question ask="Why does my report only have numbers in it?">
          <p>
            {f.local
              ? "Claude can’t be asked from here, so reports are made by counting. Open this page in Claude, signed in, and allow it to use Claude when it asks. Everything else works the same."
              : "This copy of the site has no AI connected. Until whoever runs it adds a Claude API key, reports are made by counting. Everything else works the same."}
          </p>
        </Question>
      )}
      <Question ask="Which chats can he read?">
        <p>
          WhatsApp, iMessage, Instagram, Messenger, Telegram, LINE and KakaoTalk, between two people or two hundred, in any language. You need at
          least 30 messages. <Link href="/setup">The setup</Link> shows you how to get the file out of each one.
        </p>
      </Question>
      <Question ask="Does he read all of it?">
        <p>
          Yes. Every message in the file is read, for the first report and for every follow-up. The top of each report says how many that was.
        </p>
        {f.ai && (
          <p>
            Years of messages are too much to read in one go. Those are read in parts, from beginning to end, with notes on each part. The report is
            written from all the notes, the messages that stood out and the latest ones. That takes longer, and you can see how far he’s got. If Claude
            declines to read one of the parts, the report says which.
          </p>
        )}
        <p>Photos, videos, voice notes and calls aren’t in the text, so he only knows that they were there.</p>
      </Question>
      <Question ask="Why isn’t all of my chat here?">
        <p>
          Some apps leave part of it out of the file. WhatsApp usually stops at the latest 40,000 messages, or at 10,000 when photos and videos come
          along. Instagram only gives you the last year unless you ask for all time. You’re told when a file looks cut short.
        </p>
        <p>If you have an older export of the same chat, add it as well. The two become one, and what’s in both is only kept once.</p>
      </Question>
      <Question ask="Will the others find out?">
        <p>
          Exporting a chat doesn’t notify anyone, and neither do we. But they wrote those messages to you and not to a pigeon, so think before you
          share a report. If WhatsApp won’t let you export a chat, someone in it has turned that off on purpose.
        </p>
      </Question>
      <Question ask="How do I delete everything?">
        <p>
          On <Link href="/chats">Your chats</Link>, with the last button on the page. If you do nothing, the messages are deleted on their own{" "}
          {days(f.keepDays)} after your last report. Reports stay until you delete them.
        </p>
      </Question>
      <Question ask="What does it cost?">
        <p>
          Nothing. Every report is free and whole, every follow-up included, and all three writers are there from the start.
          {f.local &&
            f.ai &&
            " In this preview the reading is done through your own Claude account, so each report counts towards your plan’s limits. A very long chat counts for more, because all of it is read every time."}
        </p>
      </Question>
      <Question ask="Can I ask for something specific?">
        <p>
          Yes. There are {FOLLOW_UP_IDS.length} follow-up reports for every chat, from what you keep arguing about to what to say next. One of them answers a
          question of your own, and one reads up to {MOST_CHATS} of your chats together. All of them are open from the start, and any of the three will write
          any of them.
        </p>
        <p>
          Before it’s written, each report asks you a few questions of its own. After those you can say what isn’t in the messages, put right what the
          last report got wrong, and add more messages. <Link href="/follow-ups">See every report and what it asks</Link>
        </p>
      </Question>
      <Question ask="Is the report in my language?">
        <p>You choose the language before it’s written, and it doesn’t have to be the one the chat is in. Only the buttons are always in English.</p>
      </Question>
      <Question ask="What if the chat is about something serious?">
        <p>
          He drops the jokes. But a report isn’t help. If you or someone in the chat could be in danger, talk to someone you trust or call your
          local emergency number.
        </p>
      </Question>
    </Page>
  );
}
