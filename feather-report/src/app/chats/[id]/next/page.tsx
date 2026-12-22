import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NextScreen } from "@/ui/NextScreen";
import { nextFrom } from "@/ui/query";

export const metadata: Metadata = { title: "The next report", robots: { index: false } };

export default async function NextPage({ params, searchParams }: PageProps<"/chats/[id]/next">) {
  const { id } = await params;
  const wanted = nextFrom(await searchParams);
  if (!wanted) redirect(`/chats/${id}#next`);
  return <NextScreen key={`${id} ${wanted.about}`} id={id} {...wanted} />;
}
