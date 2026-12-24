import type { Metadata } from "next";
import { sampleFollowUps } from "@/engine/samples";
import { FollowUps } from "@/ui/FollowUps";

export const metadata: Metadata = {
  title: "Every follow-up report",
  description: "All the reports you can order after the first one, and the questions each of them asks before it’s written.",
};

export default function FollowUpsPage() {
  return <FollowUps samples={sampleFollowUps()} />;
}
