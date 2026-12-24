import type { Metadata } from "next";
import { features } from "@/server/settings";
import { Faq } from "@/ui/Info";

export const metadata: Metadata = { title: "Questions" };
export default function FaqPage() {
  return <Faq features={features()} />;
}
