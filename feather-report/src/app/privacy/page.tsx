import type { Metadata } from "next";
import { features } from "@/server/settings";
import { Privacy } from "@/ui/Info";

export const metadata: Metadata = { title: "Privacy" };
// What it says depends on how this copy is set up.
export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  return <Privacy features={features()} />;
}
