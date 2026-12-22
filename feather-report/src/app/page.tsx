import { frontSample } from "@/engine/samples";
import { features } from "@/server/settings";
import { Landing } from "@/ui/Landing";

const excerpt = frontSample();

export default function Home() {
  return <Landing features={features()} excerpt={excerpt} />;
}
