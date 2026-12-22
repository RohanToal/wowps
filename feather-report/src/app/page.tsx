import { findSample, sampleDoc } from "@/engine/samples";
import { features } from "@/server/settings";
import { Landing } from "@/ui/Landing";

// How long things are kept comes from the environment the app is running in, not the one it was built in.
export const dynamic = "force-dynamic";

const excerpt = sampleDoc(findSample("quizteama-aguilera")!);

export default function Home() {
  return <Landing features={features()} excerpt={excerpt} />;
}
