import { findSample, sampleChat, sampleDoc } from "@/engine/samples";
import { features } from "@/server/settings";
import { Landing, type Excerpt } from "@/ui/Landing";

const quiz = findSample("quizteama-aguilera")!;
const { people, messages } = sampleChat(quiz);
const excerpt: Excerpt = { doc: sampleDoc(quiz), people: people.map((p) => p.name), messages: messages.length, date: messages[messages.length - 1].at };

export default function Home() {
  return <Landing features={features()} excerpt={excerpt} />;
}
