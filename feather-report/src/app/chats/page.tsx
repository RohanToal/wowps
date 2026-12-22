import type { Metadata } from "next";
import { Chats } from "@/ui/Chats";

export const metadata: Metadata = { title: "Your chats", robots: { index: false } };

export default function ChatsPage() {
  return <Chats />;
}
