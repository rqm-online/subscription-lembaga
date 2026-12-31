"use client";

import { useState } from "react";
import {
  ArrowRight,
  GraduationCap,
  LogIn,
  Mail,
  MessageCircle,
  Monitor,
  Phone,
  Search,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import type { HomePageConfig } from "@/lib/home-config";
import {
  BrandLogoMark,
  PreviewSafeLink,
  PsbCountdownBlock,
  buildWaUrl,
  getVisibleNavAnchors,
  type HomeProfilInfo,
} from "./home-shared";
import { getFirstUnlockedKioskPath, isFeatureLocked, type FeatureKey } from "@/lib/features";

interface HomeHeaderProps {
  config: HomePageConfig;
  profil: HomeProfilInfo;
  isPreview?: boolean;
  lockedFeatures?: FeatureKey[];
}

export function HomeNavbar({ config, profil, isPreview, lockedFeatures = [] }: HomeHeaderProps) {
  const canPsb = !isFeatureLocked(lockedFeatures, "db.psb");
  const canOrtu = !isFeatureLocked(lockedFeatures, "portal.ortu");
  const canGuru = !isFeatureLocked(lockedFeatures, "portal.guru");
  const anchors = getVisibleNavAnchors(config);
  const templateId = config.templateId;
  const heroVisible = config.sectionsVisible.hero;
  const waUrl = buildWaUrl(config.kontakFooter.nomorWhatsapp);
  const isOverlayHero =
    heroVisible && (templateId === "teladan" || templateId === "silaturahim");

  const navPositionClass = isPreview ? "sticky top-0" : isOverlayHero ? "absolute top-0 inset-x-0" : "sticky top-0";

  if (templateId === "pradita") {
    return (
      <header className={`${isPreview ? "sticky top-0" : "sticky top-0"} z-40 shadow-sm`}>
        {/* Top Utility Info Bar (Pradita style) */}
        <div className="bg-slate-950 text-slate-200 text-xs">
          <div className="max-w-6xl mx-auto px-4 md:px-6 min-h-9 py-1.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-4">
              {config.kontakFooter.nomorWhatsapp && (
                <PreviewSafeLink
                  href={waUrl}
                  isPreview={isPreview}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 text-amber-400" />
                  <span>{config.kontakFooter.nomorWhatsapp}</span>
                </PreviewSafeLink>
              )}
              {config.kontakFooter.email && (
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <Mail className="w-3.5 h-3.5 text-amber-400" />
                  <span>{config.kontakFooter.email}</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {canOrtu && (
                <PreviewSafeLink
                  href="/portal-ortu"
                  isPreview={isPreview}
                  className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors"
                >
                  Portal Ortu
                </PreviewSafeLink>
              )}
              {canPsb && (
                <PreviewSafeLink
                  href={profil.isPsbAktif ? "/psb" : waUrl}
                  isPreview={isPreview}
                  className="px-3 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold uppercase tracking-wide transition-colors"
                >
                  {profil.isPsbAktif ? "Mau Daftar?" : "Info PSB"}
                </PreviewSafeLink>
              )}
            </div>
          </div>
        </div>

        {/* Main White Navbar */}
        <nav className="bg-white/95 backdrop-blur-md border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogoMark urlLogo={profil.urlLogo} namaRumahQuran={profil.namaRumahQuran} />
              <span className="font-bold text-lg md:text-xl tracking-tight text-slate-900 truncate">
                {profil.namaRumahQuran}
              </span>
            </div>

            <div className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-700">
              {anchors.map((a) => (
                <PreviewSafeLink
                  key={a.href}
                  href={a.href}
                  isPreview={isPreview}
                  className="hover:text-emerald-600 transition-colors"
                >
                  {a.label}
                </PreviewSafeLink>
              ))}
              {canGuru && (
                <PreviewSafeLink
                  href="/portal-guru"
                  isPreview={isPreview}
                  className="hover:text-emerald-600 transition-colors"
                >
                  Portal Guru
                </PreviewSafeLink>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <PreviewSafeLink
                href="/login"
                isPreview={isPreview}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs md:text-sm font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>Pengurus</span>
              </PreviewSafeLink>
            </div>
          </div>
        </nav>
      </header>
    );
  }

  if (isOverlayHero) {
    return (
      <header className={`${navPositionClass} z-40 text-white`}>
        {templateId === "silaturahim" && (
          <div className="border-b border-white/15 bg-black/35 backdrop-blur-xs text-[11px] text-white/85">
            <div className="max-w-6xl mx-auto px-4 md:px-6 h-8 flex items-center justify-end gap-4">
              {config.kontakFooter.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3 h-3" /> {config.kontakFooter.email}
                </span>
              )}
              {config.kontakFooter.nomorWhatsapp && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" /> {config.kontakFooter.nomorWhatsapp}
                </span>
              )}
            </div>
          </div>
        )}
        <nav className="bg-gradient-to-b from-black/65 to-transparent">
          <div className="max-w-6xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogoMark
                urlLogo={profil.urlLogo}
                namaRumahQuran={profil.namaRumahQuran}
                boxClassName="w-10 h-10 bg-white/15 border border-white/25 backdrop-blur-md rounded-xl flex items-center justify-center text-white overflow-hidden"
              />
              <span className="font-bold text-lg md:text-xl tracking-tight text-white truncate drop-shadow-xs">
                {profil.namaRumahQuran}
              </span>
            </div>

            <div className="hidden md:flex items-center gap-6 text-xs font-bold uppercase tracking-wider text-white/90">
              {anchors.map((a) => (
                <PreviewSafeLink
                  key={a.href}
                  href={a.href}
                  isPreview={isPreview}
                  className="hover:text-white transition-colors py-1 border-b-2 border-transparent hover:border-amber-400"
                >
                  {a.label}
                </PreviewSafeLink>
              ))}
              {canOrtu && (
                <PreviewSafeLink
                  href="/portal-ortu"
                  isPreview={isPreview}
                  className="hover:text-white transition-colors py-1 border-b-2 border-transparent hover:border-amber-400"
                >
                  Portal Ortu
                </PreviewSafeLink>
              )}
              <PreviewSafeLink
                href="/login"
                isPreview={isPreview}
                className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white transition-colors"
              >
                Pengurus
              </PreviewSafeLink>
            </div>

            <div className="md:hidden">
              <PreviewSafeLink
                href="/login"
                isPreview={isPreview}
                className="px-3 py-1.5 rounded-lg bg-white/15 border border-white/25 text-xs font-semibold text-white"
              >
                Masuk
              </PreviewSafeLink>
            </div>
          </div>
        </nav>
      </header>
    );
  }

  // Labschool & Klasik solid clean navbar
  return (
    <nav className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200 shadow-xs">
      <div className="max-w-6xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogoMark urlLogo={profil.urlLogo} namaRumahQuran={profil.namaRumahQuran} />
          <span className="font-bold text-lg md:text-xl tracking-tight text-slate-900 truncate">
            {profil.namaRumahQuran}
          </span>
        </div>

        <div className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {anchors.map((a) => (
            <PreviewSafeLink
              key={a.href}
              href={a.href}
              isPreview={isPreview}
              className="hover:text-emerald-600 transition-colors"
            >
              {a.label}
            </PreviewSafeLink>
          ))}
          {canOrtu && (
            <PreviewSafeLink
              href="/portal-ortu"
              isPreview={isPreview}
              className="hover:text-emerald-600 transition-colors"
            >
              Portal Ortu
            </PreviewSafeLink>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PreviewSafeLink
            href="/login"
            isPreview={isPreview}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs md:text-sm font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>Pengurus</span>
          </PreviewSafeLink>
          {templateId === "labschool" && canPsb && (
            <PreviewSafeLink
              href={profil.isPsbAktif ? "/psb" : waUrl}
              isPreview={isPreview}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs md:text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors shadow-xs"
            >
              <span>{profil.isPsbAktif ? "Daftar PSB" : "Hubungi Admin"}</span>
            </PreviewSafeLink>
          )}
        </div>
      </div>
    </nav>
  );
}

export function HomeHeroSection({ config, profil, isPreview, lockedFeatures = [] }: HomeHeaderProps) {
  const [teladanQuery, setTeladanQuery] = useState("");
  const { hero, kontakFooter, templateId } = config;
  const canPsb = !isFeatureLocked(lockedFeatures, "db.psb");
  const canOrtu = !isFeatureLocked(lockedFeatures, "portal.ortu");
  const canGuru = !isFeatureLocked(lockedFeatures, "portal.guru");
  const canKiosk = Boolean(getFirstUnlockedKioskPath(lockedFeatures));
  const waUrl = buildWaUrl(kontakFooter.nomorWhatsapp);
  const ctaPrimaryHref = profil.isPsbAktif ? "/psb" : waUrl;
  const ctaPrimaryText = profil.isPsbAktif ? hero.ctaUtamaLabel || "Daftar Sekarang" : "Hubungi Admin";

  if (templateId === "labschool") {
    return (
      <section className="relative overflow-hidden bg-[#071126] text-white">
        {/* Background photo right side with smooth fade */}
        {hero.bannerImageUrl ? (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-45"
            style={{ backgroundImage: `url(${hero.bannerImageUrl})` }}
          />
        ) : (
          <div className="absolute inset-0 opacity-30 bg-[radial-gradient(circle_at_75%_35%,var(--theme-500,#059669),transparent_55%)]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#071126] via-[#071126]/90 to-[#071126]/35" />

        <div className="max-w-6xl mx-auto px-4 md:px-6 py-16 md:py-24 relative z-10">
          <div className="max-w-2xl space-y-5">
            {hero.lokasiBadge && (
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-medium text-slate-200 backdrop-blur-xs">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {profil.namaRumahQuran} • {hero.lokasiBadge}
                </span>
              </div>
            )}

            <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight leading-[1.08]">
              <span className="block text-white">{hero.judulUtama}</span>
              <span className="block text-emerald-400 mt-1">{hero.judulAksen}</span>
            </h1>

            {hero.tagline && (
              <p className="text-lg md:text-xl font-semibold text-slate-100">{hero.tagline}</p>
            )}

            <p className="text-sm md:text-base text-slate-300 leading-relaxed max-w-xl">
              {hero.deskripsi}
            </p>

            <PsbCountdownBlock
              isPsbAktif={profil.isPsbAktif}
              isCountdownAktif={profil.isCountdownAktif}
              batasWaktuPsb={profil.batasWaktuPsb}
              labelClassName="text-xs font-bold uppercase tracking-widest mb-2 text-emerald-300"
            />

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <PreviewSafeLink
                href={ctaPrimaryHref}
                isPreview={isPreview}
                target={profil.isPsbAktif ? undefined : "_blank"}
                rel={profil.isPsbAktif ? undefined : "noreferrer"}
                className="inline-flex items-center gap-2.5 px-6 py-3 rounded-full bg-white text-slate-900 font-bold text-sm hover:bg-slate-100 transition-all shadow-lg"
              >
                <span>{ctaPrimaryText}</span>
                <span className="w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </PreviewSafeLink>
              <PreviewSafeLink
                href={hero.ctaSekunderHref || "/akses-absen"}
                isPreview={isPreview}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-colors backdrop-blur-xs"
              >
                <Monitor className="w-4 h-4" />
                <span>{hero.ctaSekunderLabel || "Kiosk Absensi"}</span>
              </PreviewSafeLink>
            </div>

            {hero.tampilkanStatistik && hero.statistik.length > 0 && (
              <div className="pt-6 mt-4 border-t border-white/15 grid grid-cols-3 gap-4 max-w-lg">
                {hero.statistik.slice(0, 3).map((stat, idx) => (
                  <div key={idx}>
                    <div className="text-2xl md:text-3xl font-extrabold text-white tabular-nums">
                      {stat.angka}
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5">{stat.label}</div>
                  </div>
                ))}
              </div>
            )}

            {hero.highlights.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {hero.highlights.map((tag, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1 rounded-full bg-white/5 border border-white/15 text-[11px] font-medium text-slate-200"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Running Ticker Bar */}
        {hero.tickerItems.length > 0 && (
          <div className="border-t border-white/10 bg-emerald-950/90 py-2.5 px-4">
            <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-[11px] font-bold tracking-widest uppercase text-emerald-200">
              {hero.tickerItems.map((item, idx) => (
                <span key={idx} className="inline-flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span>{item}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>
    );
  }

  if (templateId === "pradita") {
    return (
      <section className="relative overflow-hidden bg-slate-900 text-white min-h-[460px] md:min-h-[540px] flex items-center">
        {hero.bannerImageUrl ? (
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${hero.bannerImageUrl})` }}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-sky-900 via-slate-900 to-emerald-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-900/65 to-slate-950/40" />

        <div className="max-w-6xl mx-auto w-full px-4 md:px-6 py-16 md:py-24 relative z-10 flex flex-col md:flex-row items-center justify-between gap-10">
          <div className="max-w-2xl space-y-5">
            <span className="inline-block px-3.5 py-1 rounded-md bg-amber-400 text-slate-950 text-xs font-extrabold uppercase tracking-wider">
              {profil.isPsbAktif ? "Pendaftaran Santri Baru Dibuka" : "Informasi Lembaga"}
            </span>
            <h1 className="text-4xl md:text-6xl font-black tracking-tight uppercase leading-[1.05]">
              <span className="block text-white">{hero.judulUtama}</span>
              <span className="block text-amber-400 mt-1">{hero.judulAksen}</span>
            </h1>
            <p className="text-base md:text-lg text-slate-200 max-w-xl leading-relaxed">
              {hero.deskripsi}
            </p>
            <PsbCountdownBlock
              isPsbAktif={profil.isPsbAktif}
              isCountdownAktif={profil.isCountdownAktif}
              batasWaktuPsb={profil.batasWaktuPsb}
              labelClassName="text-xs font-bold uppercase tracking-widest mb-2 text-amber-300"
            />
            <div className="flex flex-wrap gap-3 pt-2">
              <PreviewSafeLink
                href={ctaPrimaryHref}
                isPreview={isPreview}
                target={profil.isPsbAktif ? undefined : "_blank"}
                rel={profil.isPsbAktif ? undefined : "noreferrer"}
                className="px-6 py-3.5 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm uppercase tracking-wider shadow-lg transition-colors inline-flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                <span>{ctaPrimaryText}</span>
              </PreviewSafeLink>
              <PreviewSafeLink
                href={hero.ctaSekunderHref || "/akses-absen"}
                isPreview={isPreview}
                className="px-6 py-3.5 rounded-md border border-white/40 bg-black/25 hover:bg-white/15 text-white font-bold text-sm uppercase tracking-wider backdrop-blur-xs transition-colors inline-flex items-center gap-2"
              >
                <Monitor className="w-4 h-4" />
                <span>{hero.ctaSekunderLabel || "Kiosk Absensi"}</span>
              </PreviewSafeLink>
            </div>
          </div>

          {hero.tampilkanStatistik && hero.statistik.length > 0 && (
            <div className="grid grid-cols-3 md:grid-cols-1 gap-3 w-full md:w-64 shrink-0">
              {hero.statistik.slice(0, 3).map((stat, idx) => (
                <div
                  key={idx}
                  className="bg-white/10 backdrop-blur-md border border-white/20 rounded-xl p-4 text-center md:text-left"
                >
                  <div className="text-2xl font-black text-amber-400 tabular-nums">{stat.angka}</div>
                  <div className="text-xs text-slate-200 font-medium">{stat.label}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  if (templateId === "teladan") {
    const quickServices = [
      canPsb ? { label: profil.isPsbAktif ? "Pendaftaran PSB" : "Hubungi Admin PSB", href: ctaPrimaryHref, icon: UserPlus } : null,
      canOrtu ? { label: "Portal Orang Tua", href: "/portal-ortu", icon: Users } : null,
      canGuru ? { label: "Portal Guru", href: "/portal-guru", icon: GraduationCap } : null,
      canKiosk ? { label: "Kiosk Absensi", href: hero.ctaSekunderHref || "/akses-absen", icon: Monitor } : null,
      { label: "Login Pengurus", href: "/login", icon: LogIn },
    ].filter((s): s is NonNullable<typeof s> => s !== null);
    const filteredServices = teladanQuery.trim()
      ? quickServices.filter((s) =>
          s.label.toLowerCase().includes(teladanQuery.trim().toLowerCase())
        )
      : quickServices;

    return (
      <section className="relative overflow-hidden bg-slate-900 text-white min-h-[500px] md:min-h-[600px] flex items-center justify-center pt-20 pb-16 px-4">
        {hero.bannerImageUrl ? (
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${hero.bannerImageUrl})` }}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-emerald-950 to-slate-950" />
        )}
        <div className="absolute inset-0 bg-black/50" />

        <div className="max-w-3xl mx-auto w-full text-center relative z-10 space-y-6">
          <h1 className="text-3xl md:text-5xl font-black uppercase tracking-wide text-white drop-shadow-md">
            {profil.namaRumahQuran}
          </h1>
          <p className="text-sm md:text-base text-white/90 max-w-xl mx-auto drop-shadow-xs">
            {hero.judulUtama} {hero.judulAksen} — {hero.tagline}
          </p>

          {/* Search / Quick Access Pill Bar (Teladan Style) */}
          <div className="bg-white rounded-full p-1.5 shadow-2xl flex items-center gap-2 max-w-xl mx-auto">
            <div className="flex items-center gap-2 pl-4 flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={teladanQuery}
                onChange={(e) => setTeladanQuery(e.target.value)}
                placeholder="Cari layanan (PSB, Portal Ortu, Guru, Kiosk)..."
                className="w-full bg-transparent text-slate-800 text-sm focus:outline-none placeholder:text-slate-400"
              />
            </div>
            <PreviewSafeLink
              href={filteredServices[0]?.href || ctaPrimaryHref}
              isPreview={isPreview}
              className="px-5 py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs md:text-sm shrink-0 transition-colors"
            >
              Buka
            </PreviewSafeLink>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {filteredServices.map((svc) => {
              const Icon = svc.icon;
              return (
                <PreviewSafeLink
                  key={svc.label}
                  href={svc.href}
                  isPreview={isPreview}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/45 hover:bg-black/65 border border-white/25 text-white text-xs font-semibold backdrop-blur-xs transition-colors"
                >
                  <Icon className="w-3.5 h-3.5 text-amber-300" />
                  <span>{svc.label}</span>
                </PreviewSafeLink>
              );
            })}
          </div>

          <PsbCountdownBlock
            isPsbAktif={profil.isPsbAktif}
            isCountdownAktif={profil.isCountdownAktif}
            batasWaktuPsb={profil.batasWaktuPsb}
            labelClassName="text-xs font-bold uppercase tracking-widest mb-2 text-amber-300"
          />
        </div>

        {/* Floating WA Button */}
        <PreviewSafeLink
          href={waUrl}
          isPreview={isPreview}
          target="_blank"
          rel="noreferrer"
          className="absolute bottom-5 right-5 z-20 w-12 h-12 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white shadow-xl flex items-center justify-center transition-transform hover:scale-105"
        >
          <MessageCircle className="w-6 h-6" />
        </PreviewSafeLink>
      </section>
    );
  }

  if (templateId === "silaturahim") {
    return (
      <section className="relative overflow-hidden bg-slate-900 text-white min-h-[500px] md:min-h-[600px] flex flex-col justify-end pt-28">
        {hero.bannerImageUrl ? (
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${hero.bannerImageUrl})` }}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-teal-950 to-slate-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/45" />

        <div className="relative z-10 max-w-6xl mx-auto w-full px-4 md:px-6 pb-10 pt-8">
          <PsbCountdownBlock
            isPsbAktif={profil.isPsbAktif}
            isCountdownAktif={profil.isCountdownAktif}
            batasWaktuPsb={profil.batasWaktuPsb}
            labelClassName="text-xs font-bold uppercase tracking-widest mb-2 text-amber-300"
          />

          <div className="border-t border-white/30 pt-6 grid md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-4">
              <h1 className="text-2xl md:text-4xl font-extrabold leading-tight text-white">
                {profil.namaRumahQuran}
              </h1>
              {hero.lokasiBadge && (
                <p className="text-xs text-amber-300 font-semibold mt-1">{hero.lokasiBadge}</p>
              )}
            </div>

            <div className="md:col-span-5">
              <p className="text-sm md:text-base text-slate-200 leading-relaxed">
                {hero.deskripsi}
              </p>
            </div>

            <div className="md:col-span-3 flex flex-col items-start md:items-end gap-2">
              <PreviewSafeLink
                href={ctaPrimaryHref}
                isPreview={isPreview}
                target={profil.isPsbAktif ? undefined : "_blank"}
                rel={profil.isPsbAktif ? undefined : "noreferrer"}
                className="inline-flex items-center gap-2 text-sm font-bold text-white hover:text-amber-300 transition-colors"
              >
                <span>{ctaPrimaryText}</span>
                <ArrowRight className="w-4 h-4" />
              </PreviewSafeLink>
              <PreviewSafeLink
                href={hero.ctaSekunderHref || "/akses-absen"}
                isPreview={isPreview}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white transition-colors"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>{hero.ctaSekunderLabel || "Kiosk Absensi"}</span>
              </PreviewSafeLink>
            </div>
          </div>
        </div>

        {/* Floating WhatsApp Bubble bottom-left (Silaturahim Style) */}
        <PreviewSafeLink
          href={waUrl}
          isPreview={isPreview}
          target="_blank"
          rel="noreferrer"
          className="absolute bottom-5 left-5 z-20 w-11 h-11 rounded-full bg-green-500 hover:bg-green-400 text-white shadow-xl flex items-center justify-center transition-transform hover:scale-105"
        >
          <MessageCircle className="w-5 h-5" />
        </PreviewSafeLink>
      </section>
    );
  }

  // Default: Template "klasik"
  return (
    <section className="pt-16 pb-20 px-4 md:px-6 md:pt-24 md:pb-28 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-50 via-white to-slate-50 relative overflow-hidden">
      {hero.bannerImageUrl && (
        <div
          className="absolute inset-0 bg-cover bg-center opacity-10 pointer-events-none"
          style={{ backgroundImage: `url(${hero.bannerImageUrl})` }}
        />
      )}
      <div className="max-w-4xl mx-auto text-center relative z-10">
        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full ${
            profil.isPsbAktif
              ? "bg-emerald-100 text-emerald-800 border-emerald-200"
              : "bg-rose-100 text-rose-800 border-rose-200"
          } text-sm font-medium mb-6 border shadow-xs`}
        >
          <span className="relative flex h-2 w-2">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full ${
                profil.isPsbAktif ? "bg-emerald-400" : "bg-rose-400"
              } opacity-75`}
            />
            <span
              className={`relative inline-flex rounded-full h-2 w-2 ${
                profil.isPsbAktif ? "bg-emerald-500" : "bg-rose-500"
              }`}
            />
          </span>
          {profil.isPsbAktif
            ? "Pendaftaran Santri Baru Dibuka"
            : "Pendaftaran Santri Baru Belum Dibuka"}
        </div>

        <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-slate-900 mb-6 leading-tight">
          {hero.judulUtama}{" "}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 to-teal-500">
            {hero.judulAksen}
          </span>
        </h1>

        <p className="text-lg md:text-xl text-slate-600 mb-4 max-w-2xl mx-auto leading-relaxed">
          {hero.deskripsi} {hero.lokasiBadge ? `Berlokasi di ${hero.lokasiBadge}.` : ""}
        </p>

        {!profil.isPsbAktif && kontakFooter.catatanTutupPsb && (
          <p className="text-sm md:text-base text-rose-600 mb-8 max-w-2xl mx-auto font-medium">
            {kontakFooter.catatanTutupPsb}
          </p>
        )}

        <PsbCountdownBlock
          isPsbAktif={profil.isPsbAktif}
          isCountdownAktif={profil.isCountdownAktif}
          batasWaktuPsb={profil.batasWaktuPsb}
        />

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mt-8">
          <PreviewSafeLink
            href={ctaPrimaryHref}
            isPreview={isPreview}
            target={profil.isPsbAktif ? undefined : "_blank"}
            rel={profil.isPsbAktif ? undefined : "noreferrer"}
            className="w-full sm:w-auto px-8 py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl shadow-lg shadow-emerald-600/20 transition-all hover:scale-105 flex items-center justify-center gap-2"
          >
            {profil.isPsbAktif ? <UserPlus className="w-5 h-5" /> : <MessageCircle className="w-5 h-5" />}
            <span>{ctaPrimaryText}</span>
          </PreviewSafeLink>

          <PreviewSafeLink
            href={hero.ctaSekunderHref || "/akses-absen"}
            isPreview={isPreview}
            className="w-full sm:w-auto px-8 py-4 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-xl border border-slate-200 shadow-xs transition-all hover:shadow-md flex items-center justify-center gap-2"
          >
            <Monitor className="w-5 h-5" />
            <span>{hero.ctaSekunderLabel || "Kiosk Absensi"}</span>
          </PreviewSafeLink>
        </div>
      </div>
    </section>
  );
}
