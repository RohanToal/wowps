import { frontSample, sampleFollowUps, sampleView } from "../src/engine/samples";
import type { Features } from "../src/shared";
import { BackendProvider, type Backend } from "../src/ui/backend";
import { ChatScreen } from "../src/ui/ChatScreen";
import { Chats } from "../src/ui/Chats";
import { FollowUps } from "../src/ui/FollowUps";
import { Faq, Privacy } from "../src/ui/Info";
import { Landing } from "../src/ui/Landing";
import { NavContext, type Nav } from "../src/ui/nav";
import { NextScreen } from "../src/ui/NextScreen";
import { Numbers } from "../src/ui/Numbers";
import { nextFrom, setupFrom } from "../src/ui/query";
import { NothingHere, ReportScreen } from "../src/ui/ReportScreen";
import { SampleScreen } from "../src/ui/SampleScreen";
import { Setup } from "../src/ui/setup/Setup";

const excerpt = frontSample();

/** Every page of the app, picked by its address the way src/app does it. */
function Screen({ href, features }: { href: string; features: Features }) {
  const { pathname, searchParams } = new URL(href, "https://here");
  const query = Object.fromEntries(searchParams);
  const [, first, id = "", part] = pathname.split("/");
  switch (first) {
    case "":
      return <Landing features={features} excerpt={excerpt} />;
    case "setup":
      return <Setup key={href} {...setupFrom(query)} />;
    case "r":
      return <ReportScreen key={id} id={id} />;
    case "samples": {
      const view = sampleView(id, part ?? null);
      return view ? <SampleScreen key={href} {...view} /> : <NothingHere />;
    }
    case "follow-ups":
      return <FollowUps samples={sampleFollowUps()} />;
    case "faq":
      return <Faq features={features} />;
    case "privacy":
      return <Privacy features={features} />;
    case "chats": {
      if (!id) return <Chats />;
      if (part === "numbers") return <Numbers id={id} />;
      const wanted = part === "next" ? nextFrom(query) : null;
      return wanted ? <NextScreen key={href} id={id} {...wanted} /> : <ChatScreen key={id} id={id} />;
    }
    default:
      return <NothingHere />;
  }
}

export function Everything({ nav, backend, href, features }: { nav: Nav; backend: Backend; href: string; features: Features }) {
  return (
    <NavContext value={nav}>
      <BackendProvider backend={backend}>
        <Screen href={href} features={features} />
      </BackendProvider>
    </NavContext>
  );
}
