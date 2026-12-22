import type { Metadata } from "next";
import { findSample } from "@/engine/samples";
import { KINDS } from "@/engine/writers";
import type { ChatKind } from "@/engine/types";
import { Setup } from "@/ui/setup/Setup";

export const metadata: Metadata = { title: "Show Frank a chat" };

export default async function SetupPage({ searchParams }: PageProps<"/setup">) {
  const { kind, sample, into, also } = await searchParams;
  return (
    <Setup
      kind={typeof kind === "string" && Object.hasOwn(KINDS, kind) ? (kind as ChatKind) : undefined}
      sample={typeof sample === "string" ? findSample(sample)?.slug : undefined}
      into={typeof into === "string" ? into : undefined}
      also={typeof also === "string" ? also.split(",").filter(Boolean) : undefined}
    />
  );
}
