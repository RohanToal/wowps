import type { Metadata } from "next";
import { setupFrom } from "@/ui/query";
import { Setup } from "@/ui/setup/Setup";

export const metadata: Metadata = { title: "Show Frank a chat" };

export default async function SetupPage({ searchParams }: PageProps<"/setup">) {
  return <Setup {...setupFrom(await searchParams)} />;
}
