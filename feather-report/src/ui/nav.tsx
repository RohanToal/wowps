"use client";

import { createContext, useContext, type AnchorHTMLAttributes, type ComponentType } from "react";

export type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

/** How screens move around. Next.js supplies one version of this, the single-file preview another. */
export interface Nav {
  Link: ComponentType<LinkProps>;
  go(href: string, how?: "push" | "replace"): void;
}

export const NavContext = createContext<Nav | null>(null);

export function useNav(): Nav {
  const nav = useContext(NavContext);
  if (!nav) throw new Error("NavContext is missing.");
  return nav;
}
