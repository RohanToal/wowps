import type { Metadata } from "next";
import { features } from "@/server/settings";
import { Faq } from "@/ui/Info";

export const metadata: Metadata = { title: "Questions" };
// What it says depends on how this copy is set up.
export const dynamic = "force-dynamic";

export default function FaqPage() {
  return <Faq features={features()} />;
}
