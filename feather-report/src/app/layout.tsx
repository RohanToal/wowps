import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { BRAND } from "@/brand";
import { settings } from "@/server/settings";
import { Providers } from "./providers";
import "@/ui/app.css";

// The site's address, and whether it has an AI, are only known once it's running. So no page is drawn while it's being built.
export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const { appUrl } = settings();
  return {
    metadataBase: appUrl ? new URL(appUrl) : undefined,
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
