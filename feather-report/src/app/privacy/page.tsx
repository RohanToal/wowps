import type { Metadata } from "next";
import { features } from "@/server/settings";
import { Privacy } from "@/ui/Info";

export const metadata: Metadata = { title: "Privacy" };
export default function PrivacyPage() {
  return <Privacy features={features()} />;
}
