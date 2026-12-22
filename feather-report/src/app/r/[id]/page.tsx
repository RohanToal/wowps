import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { viewReport } from "@/server/reports";
import { currentOwner } from "@/server/visitors";
import { Problem } from "@/shared";
import { ReportScreen } from "@/ui/ReportScreen";

const load = cache(async (id: string) => {
  try {
    return (await viewReport(id, await currentOwner())).view;
  } catch (e) {
    if (e instanceof Problem) return null;
    throw e;
  }
});

export async function generateMetadata({ params }: PageProps<"/r/[id]">): Promise<Metadata> {
  const view = await load((await params).id);
  return {
    title: view?.doc?.title || "A report",
    description: view?.doc?.dek,
    // Shared by link means shared with whoever has the link, and not with search engines.
    robots: { index: false, follow: false },
  };
}

export default async function ReportPage({ params }: PageProps<"/r/[id]">) {
  const { id } = await params;
  const view = await load(id);
  if (!view) notFound();
  return <ReportScreen key={id} id={id} first={view} />;
}
