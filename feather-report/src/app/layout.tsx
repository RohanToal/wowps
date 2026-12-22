import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { BRAND } from "@/brand";
import { settings } from "@/server/settings";
import { Providers } from "./providers";
import "@/ui/app.css";

// The site's address, and whether it has an AI, are only known once it's running. So no page is drawn while it's being built.
export const dynamic = "force-dynamic";

/** Pictures that go with a link need a full address. Without APP_URL, that's wherever this page was asked for. */
async function address(): Promise<URL | undefined> {
  const { appUrl } = settings();
  if (appUrl) return new URL(appUrl);
  const h = await headers();
  const asked = `${h.get("x-forwarded-proto")?.split(",")[0] ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  return URL.canParse(asked) ? new URL(asked) : undefined;
}

export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: await address(),
    title: { default: `${BRAND.name}: let a pigeon read your messages`, template: `%s · ${BRAND.name}` },
    description: BRAND.tagline,
    applicationName: BRAND.name,
    openGraph: { siteName: BRAND.name, type: "website" },
    twitter: { card: "summary_large_image" },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9c0b8" },
    { media: "(prefers-color-scheme: dark)", color: "#2a1b28" },
  ],
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
