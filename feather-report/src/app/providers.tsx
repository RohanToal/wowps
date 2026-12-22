"use client";

import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, type ReactNode } from "react";
import { BackendProvider } from "@/ui/backend";
import { http } from "@/ui/http";
import { NavContext, type LinkProps, type Nav } from "@/ui/nav";

const Link = (props: LinkProps) => <NextLink {...props} />;

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();
  const nav = useMemo<Nav>(() => ({ Link, go: (href, how = "push") => router[how](href), anchor: () => window.location.hash.slice(1) }), [router]);
  return (
    <NavContext value={nav}>
      <BackendProvider backend={http}>{children}</BackendProvider>
    </NavContext>
  );
}
