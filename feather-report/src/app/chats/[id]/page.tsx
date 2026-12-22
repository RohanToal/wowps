import type { Metadata } from "next";
import { isWriter } from "@/engine/writers";
import { ChatScreen } from "@/ui/ChatScreen";

export const metadata: Metadata = { title: "Chat", robots: { index: false } };

export default async function ChatPage({ params, searchParams }: PageProps<"/chats/[id]">) {
  const { id } = await params;
  const { ask, writer } = await searchParams;
  return (
    <ChatScreen
      key={id}
      id={id}
      ask={typeof ask === "string" ? ask.slice(0, 500) : undefined}
      writer={typeof writer === "string" && isWriter(writer) ? writer : undefined}
    />
  );
}
