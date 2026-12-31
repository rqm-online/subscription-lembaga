"use client";

import { usePathname } from "next/navigation";

export function extractSlugFromPathname(pathname: string | null | undefined): string | null {
  if (!pathname) return null;
  const match = pathname.match(/^\/l\/([^/]+)(?:\/|$)/);
  return match ? match[1] : null;
}

export function useTenantBasePath(): string {
  const pathname = usePathname();
  const slug = extractSlugFromPathname(pathname);
  return slug ? `/l/${slug}` : "";
}

export function useTenantSlug(): string | null {
  const pathname = usePathname();
  return extractSlugFromPathname(pathname);
}

export function prefixTenantPath(href: string, basePath: string): string {
  if (!basePath) return href;
  if (
    !href ||
    href.startsWith("#") ||
    href.startsWith("http://") ||
    href.startsWith("https://") ||
    href.startsWith("mailto:") ||
    href.startsWith("tel:") ||
    href.startsWith("/l/")
  ) {
    return href;
  }
  if (href === "/") return basePath;
  return `${basePath}${href.startsWith("/") ? href : `/${href}`}`;
}
