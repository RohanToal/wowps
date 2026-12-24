import type { Metadata } from "next";
import { Numbers } from "@/ui/Numbers";

export const metadata: Metadata = { title: "The numbers", robots: { index: false } };

export default async function NumbersPage({ params }: PageProps<"/chats/[id]/numbers">) {
  return <Numbers id={(await params).id} />;
}
