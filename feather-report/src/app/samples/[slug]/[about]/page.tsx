import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sampleView } from "@/engine/samples";
import { SampleScreen } from "@/ui/SampleScreen";

type Props = PageProps<"/samples/[slug]/[about]">;

const viewFor = async ({ params }: Props) => {
  const { slug, about } = await params;
  return sampleView(slug, about);
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const view = await viewFor(props);
  return view ? { title: `${view.doc.title} (sample)`, description: view.doc.dek } : {};
}

export default async function SampleFollowUpPage(props: Props) {
  const view = await viewFor(props);
  if (!view) notFound();
  return <SampleScreen {...view} />;
}
