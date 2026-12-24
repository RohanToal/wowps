import type { Metadata } from "next";
import { ChatScreen } from "@/ui/ChatScreen";

export const metadata: Metadata = { title: "Chat", robots: { index: false } };

export default async function ChatPage({ params }: PageProps<"/chats/[id]">) {
  const { id } = await params;
  return <ChatScreen key={id} id={id} />;
}
