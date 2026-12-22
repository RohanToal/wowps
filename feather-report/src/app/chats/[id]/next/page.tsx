import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isFollowUp } from "@/engine/followups";
import { isWriter } from "@/engine/writers";
import { NextScreen } from "@/ui/NextScreen";

export const metadata: Metadata = { title: "The next report", robots: { index: false } };

export default async function NextPage({ params, searchParams }: PageProps<"/chats/[id]/next">) {
  const { id } = await params;
  const { about, ask, writer, with: also } = await searchParams;
  if (!isFollowUp(about)) redirect(`/chats/${id}#next`);
  return (
    <NextScreen
      key={`${id} ${about}`}
      id={id}
      about={about}
      ask={typeof ask === "string" ? ask.slice(0, 500) : undefined}
      writer={typeof writer === "string" && isWriter(writer) ? writer : undefined}
      also={typeof also === "string" ? also.split(",").filter(Boolean) : undefined}
    />
  );
}
