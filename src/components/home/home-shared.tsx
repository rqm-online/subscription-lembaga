"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BookOpen } from "lucide-react";
import CountdownTimer from "@/components/CountdownTimer";
import type { HomePageConfig, HomeSectionKey } from "@/lib/home-config";
import { prefixTenantPath, useTenantBasePath } from "@/lib/tenant-path";

export interface HomeProfilInfo {
  namaRumahQuran: string;
  urlLogo: string;
  isPsbAktif: boolean;
  isCountdownAktif: boolean;
  batasWaktuPsb: Date | string | null;
}

export function buildWaUrl(rawWa: string): string {
  const digits = rawWa.replace(/\D/g, "");
  if (!digits) return "https://wa.me/6281394940401";
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}`;
}

export function PreviewSafeLink({
  href,
  isPreview,
  className,
  children,
  target,
  rel,
}: {
  href: string;
  isPreview?: boolean;
  className?: string;
  children: ReactNode;
  target?: string;
  rel?: string;
}) {
  const basePath = useTenantBasePath();
  const resolvedHref = prefixTenantPath(href, basePath);

  if (isPreview) {
    return (
      <a
        href={resolvedHref}
        onClick={(e) => e.preventDefault()}
        className={className}
      >
        {children}
      </a>
    );
  }

  if (resolvedHref.startsWith("http://") || resolvedHref.startsWith("https://")) {
    return (
      <a href={resolvedHref} target={target} rel={rel} className={className}>
        {children}
      </a>
    );
  }

  return (
    <Link href={resolvedHref} className={className}>
      {children}
    </Link>
  );
}

export function BrandLogoMark({
  urlLogo,
  namaRumahQuran,
  boxClassName = "w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center text-white shadow-sm overflow-hidden",
  iconClassName = "w-6 h-6",
}: {
  urlLogo?: string;
  namaRumahQuran: string;
  boxClassName?: string;
  iconClassName?: string;
}) {
  return (
    <div className={boxClassName}>
      {urlLogo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={urlLogo}
          alt={namaRumahQuran}
          className="w-full h-full object-cover bg-white"
        />
      ) : (
        <BookOpen className={iconClassName} />
      )}
    </div>
  );
}

export function PsbCountdownBlock({
  isPsbAktif,
  isCountdownAktif,
  batasWaktuPsb,
  labelClassName = "text-xs font-bold uppercase tracking-widest mb-3 text-slate-400",
}: {
  isPsbAktif: boolean;
  isCountdownAktif: boolean;
  batasWaktuPsb: Date | string | null;
  labelClassName?: string;
}) {
  if (!isPsbAktif || !isCountdownAktif || !batasWaktuPsb) return null;
  const parsed = typeof batasWaktuPsb === "string" ? new Date(batasWaktuPsb) : batasWaktuPsb;
  if (Number.isNaN(parsed.getTime())) return null;

  return (
    <div className="mt-6 mb-4">
      <p className={labelClassName}>Sisa Waktu Pendaftaran</p>
      <CountdownTimer targetDate={parsed} />
    </div>
  );
}

const SECTION_ANCHORS: Partial<Record<HomeSectionKey, { href: string; label: string }>> = {
  sambutan: { href: "#sambutan", label: "Visi" },
  visiPilar: { href: "#visi", label: "Pilar" },
  jadwalKbm: { href: "#kbm", label: "Kegiatan" },
  materi: { href: "#materi", label: "Materi" },
  alurKbm: { href: "#proses", label: "Alur KBM" },
};

export function getVisibleNavAnchors(config: HomePageConfig): { href: string; label: string }[] {
  const anchors: { href: string; label: string }[] = [];
  for (const key of config.sectionOrder) {
    if (!config.sectionsVisible[key]) continue;
    const item = SECTION_ANCHORS[key];
    if (item) anchors.push(item);
  }
  return anchors;
}
