import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findSample, sampleChat, sampleDoc, SAMPLES } from "@/engine/samples";
import { SampleScreen } from "@/ui/SampleScreen";

// Link previews carry the site's own address, which is only known once it's running.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/samples/[slug]">): Promise<Metadata> {
  const sample = findSample((await params).slug);
  if (!sample) return {};
  const { title, dek } = sampleDoc(sample);
  return { title: `${title} (sample)`, description: dek };
}

export default async function SamplePage({ params }: PageProps<"/samples/[slug]">) {
  const sample = findSample((await params).slug);
  if (!sample) notFound();
  const other = SAMPLES.find((s) => s !== sample)!;
  return (
    <SampleScreen
      slug={sample.slug}
      writer={sample.writer}
      doc={sampleDoc(sample)}
      chat={sampleChat(sample)}
      other={{ slug: other.slug, title: sampleDoc(other).title, teaser: other.teaser }}
    />
  );
}
