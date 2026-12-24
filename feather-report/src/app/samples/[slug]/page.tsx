import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sampleView } from "@/engine/samples";
import { SampleScreen } from "@/ui/SampleScreen";

export async function generateMetadata({ params }: PageProps<"/samples/[slug]">): Promise<Metadata> {
  const view = sampleView((await params).slug);
  return view ? { title: `${view.doc.title} (sample)`, description: view.doc.dek } : {};
}

export default async function SamplePage({ params }: PageProps<"/samples/[slug]">) {
  const view = sampleView((await params).slug);
  if (!view) notFound();
  return <SampleScreen {...view} />;
}
