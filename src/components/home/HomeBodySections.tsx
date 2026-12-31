"use client";

import {
  ArrowRight,
  Award,
  BookMarked,
  BookOpen,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  Heart,
  MessageCircle,
  Monitor,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import type { HomePageConfig, HomeSectionKey } from "@/lib/home-config";
import {
  BrandLogoMark,
  PreviewSafeLink,
  buildWaUrl,
  type HomeProfilInfo,
} from "./home-shared";
import { getFirstUnlockedKioskPath, isFeatureLocked, type FeatureKey } from "@/lib/features";

interface SectionProps {
  config: HomePageConfig;
  profil: HomeProfilInfo;
  isPreview?: boolean;
  lockedFeatures?: FeatureKey[];
}

const PILAR_COLOR_STYLES = {
  blue: "bg-blue-100 text-blue-600",
  amber: "bg-amber-100 text-amber-600",
  emerald: "bg-emerald-100 text-emerald-600",
  purple: "bg-purple-100 text-purple-600",
} as const;

const PILAR_ICONS = [Heart, ShieldCheck, BookMarked, Sparkles];

const VISI_GRID_ICONS = [Sparkles, Compass, Heart, Award];

const KELAS_CARD_STYLES = {
  amber: {
    card: "bg-amber-400 text-amber-950 shadow-amber-900/10",
    jam: "opacity-80",
    box: "bg-white/45",
    heading: "text-amber-950",
    body: "text-amber-950/90",
  },
  teal: {
    card: "bg-teal-700 text-white shadow-teal-900/10",
    jam: "text-teal-100",
    box: "bg-black/20",
    heading: "text-teal-100",
    body: "text-teal-50",
  },
  indigo: {
    card: "bg-indigo-900 text-white shadow-indigo-900/10",
    jam: "text-indigo-200",
    box: "bg-black/20",
    heading: "text-indigo-100",
    body: "text-indigo-50",
  },
  emerald: {
    card: "bg-emerald-700 text-white shadow-emerald-900/10",
    jam: "text-emerald-100",
    box: "bg-black/20",
    heading: "text-emerald-100",
    body: "text-emerald-50",
  },
} as const;

const MATERI_TITLE_COLORS = {
  amber: "text-amber-400",
  teal: "text-teal-300",
  indigo: "text-indigo-300",
  emerald: "text-emerald-300",
} as const;

function AksesCepatSection({ config, profil, isPreview, lockedFeatures = [] }: SectionProps) {
  const waUrl = buildWaUrl(config.kontakFooter.nomorWhatsapp);
  const canPsb = !isFeatureLocked(lockedFeatures, "db.psb");
  const canOrtu = !isFeatureLocked(lockedFeatures, "portal.ortu");
  const canGuru = !isFeatureLocked(lockedFeatures, "portal.guru");
  const canPrivat = !isFeatureLocked(lockedFeatures, "portal.privat");
  const canKiosk = Boolean(getFirstUnlockedKioskPath(lockedFeatures));

  const cards = [
    canPsb
      ? {
          title: profil.isPsbAktif ? "Pendaftaran PSB" : "Hubungi Admin PSB",
          desc: profil.isPsbAktif ? "Formulir pendaftaran santri baru online" : "Daftar tunggu & informasi pendaftaran",
          href: profil.isPsbAktif ? "/psb" : waUrl,
          icon: UserPlus,
          highlight: true,
        }
      : null,
    canOrtu
      ? {
          title: "Portal Orang Tua",
          desc: "Mutaba'ah, izin sakit, tabungan & infaq",
          href: "/portal-ortu",
          icon: Users,
          highlight: false,
        }
      : null,
    canGuru
      ? {
          title: "Portal Guru",
          desc: "Absensi halaqoh, mutaba'ah & kafalah",
          href: "/portal-guru",
          icon: GraduationCap,
          highlight: false,
        }
      : null,
    canPrivat
      ? {
          title: "Portal Privat",
          desc: "Jadwal & laporan bimbingan privat",
          href: "/portal-privat",
          icon: UserCheck,
          highlight: false,
        }
      : null,
    canKiosk
      ? {
          title: "Kiosk Absensi",
          desc: "Scan QR & input absen harian petugas",
          href: "/akses-absen",
          icon: Monitor,
          highlight: false,
        }
      : null,
  ].filter((c): c is NonNullable<typeof c> => c !== null);

  return (
    <section id="portal" className="py-12 px-4 md:px-6 bg-slate-50 border-b border-slate-200/70">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">
              Layanan Satu Pintu
            </p>
            <h2 className="text-xl md:text-2xl font-bold text-slate-900 mt-1">
              Akses Cepat Portal Lembaga
            </h2>
          </div>
          <PreviewSafeLink
            href="/login"
            isPreview={isPreview}
            className="text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
          >
            <span>Login Admin / Pengurus</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </PreviewSafeLink>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {cards.map((item) => {
            const Icon = item.icon;
            return (
              <PreviewSafeLink
                key={item.title}
                href={item.href}
                isPreview={isPreview}
                target={item.href.startsWith("http") ? "_blank" : undefined}
                rel={item.href.startsWith("http") ? "noreferrer" : undefined}
                className={`rounded-2xl p-4 border transition-all flex flex-col justify-between gap-3 group ${
                  item.highlight
                    ? "bg-emerald-600 border-emerald-600 text-white shadow-md hover:bg-emerald-700"
                    : "bg-white border-slate-200 hover:border-emerald-300 hover:shadow-md"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      item.highlight
                        ? "bg-white/20 text-white"
                        : "bg-emerald-50 text-emerald-600"
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <ArrowRight
                    className={`w-4 h-4 transition-transform group-hover:translate-x-0.5 ${
                      item.highlight ? "text-white/80" : "text-slate-400"
                    }`}
                  />
                </div>
                <div>
                  <h3
                    className={`font-bold text-sm ${
                      item.highlight ? "text-white" : "text-slate-900"
                    }`}
                  >
                    {item.title}
                  </h3>
                  <p
                    className={`text-xs mt-0.5 leading-relaxed ${
                      item.highlight ? "text-white/85" : "text-slate-500"
                    }`}
                  >
                    {item.desc}
                  </p>
                </div>
              </PreviewSafeLink>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function SambutanSection({ config, profil, isPreview }: SectionProps) {
  const { sambutan } = config;
  return (
    <section id="sambutan" className="py-16 md:py-24 px-4 md:px-6 bg-white border-b border-slate-100">
      <div className="max-w-6xl mx-auto grid md:grid-cols-12 gap-10 items-center">
        {/* Foto Pimpinan (Kiri) */}
        <div className="md:col-span-5">
          <div className="relative rounded-3xl overflow-hidden bg-slate-900 aspect-[4/5] max-w-sm mx-auto shadow-xl border border-slate-200">
            {sambutan.fotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={sambutan.fotoUrl}
                alt={sambutan.namaPimpinan}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-emerald-950 to-slate-950 p-8 text-center">
                <BrandLogoMark
                  urlLogo={profil.urlLogo}
                  namaRumahQuran={profil.namaRumahQuran}
                  boxClassName="w-24 h-24 rounded-3xl bg-white/10 border border-white/20 flex items-center justify-center text-white mb-4 overflow-hidden"
                  iconClassName="w-12 h-12"
                />
                <p className="text-sm font-semibold text-white/80">{profil.namaRumahQuran}</p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent p-6 text-white">
              <p className="text-xs text-slate-300 font-medium">{sambutan.jabatanPimpinan}</p>
              <p className="text-lg font-bold mt-0.5">{sambutan.namaPimpinan}</p>
            </div>
          </div>
        </div>

        {/* Visi & Grid 2x2 (Kanan) */}
        <div className="md:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
            <span>{sambutan.eyebrow}</span>
          </div>

          <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 leading-tight">
            {sambutan.judul}
          </h2>

          <p className="text-slate-600 leading-relaxed text-base">{sambutan.deskripsi}</p>

          <div className="grid sm:grid-cols-2 gap-4 pt-2">
            {sambutan.poinVisi.map((point, idx) => {
              const Icon = VISI_GRID_ICONS[idx % VISI_GRID_ICONS.length];
              return (
                <div
                  key={idx}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 hover:border-emerald-300 transition-colors flex items-start gap-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">{point.judul}</h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {point.deskripsi}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2">
            <PreviewSafeLink
              href={profil.isPsbAktif ? "/psb" : buildWaUrl(config.kontakFooter.nomorWhatsapp)}
              isPreview={isPreview}
              className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
            >
              <span>{profil.isPsbAktif ? "Daftar Santri Baru" : "Informasi Pendaftaran"}</span>
              <ArrowRight className="w-4 h-4" />
            </PreviewSafeLink>
          </div>
        </div>
      </div>
    </section>
  );
}

function VisiPilarSection({ config }: { config: HomePageConfig }) {
  const { visiPilar } = config;
  return (
    <section id="visi" className="py-20 px-4 md:px-6 bg-white border-y border-slate-100">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">{visiPilar.judul}</h2>
          <p className="text-slate-500 max-w-2xl mx-auto">{visiPilar.subjudul}</p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {visiPilar.items.map((item, idx) => {
            const Icon = PILAR_ICONS[idx % PILAR_ICONS.length];
            const iconBg = PILAR_COLOR_STYLES[item.warna] ?? PILAR_COLOR_STYLES.emerald;
            return (
              <div
                key={idx}
                className="bg-slate-50 rounded-3xl p-8 border border-slate-100 hover:shadow-xl hover:shadow-emerald-900/5 transition-all group flex flex-col justify-between"
              >
                <div>
                  <div
                    className={`w-14 h-14 ${iconBg} rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform`}
                  >
                    <Icon className="w-7 h-7" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 mb-4">{item.judul}</h3>
                  <p className="text-slate-600 leading-relaxed mb-6">{item.deskripsi}</p>
                </div>
                {item.kutipan && (
                  <div className="p-4 bg-white rounded-xl border border-slate-200 text-sm text-slate-700 italic">
                    {item.kutipan}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function JadwalKbmSection({ config }: { config: HomePageConfig }) {
  const { jadwalKbm } = config;
  return (
    <section id="kbm" className="py-20 px-4 md:px-6 bg-slate-50">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">{jadwalKbm.judul}</h2>
          <p className="text-slate-500 max-w-2xl mx-auto">{jadwalKbm.subjudul}</p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {jadwalKbm.kelas.map((kls, idx) => {
            const style = KELAS_CARD_STYLES[kls.tema] ?? KELAS_CARD_STYLES.teal;
            const Icon = idx === 1 ? CalendarDays : Clock;
            return (
              <div
                key={idx}
                className={`${style.card} rounded-3xl p-8 shadow-xl overflow-hidden relative`}
              >
                <div className="absolute -right-10 -top-10 opacity-10">
                  <Icon className="w-48 h-48" />
                </div>
                <h3 className="text-2xl font-bold mb-2 flex items-center gap-2 relative z-10">
                  <Icon className="w-6 h-6" /> {kls.nama}
                </h3>
                <p className={`font-semibold text-lg mb-8 relative z-10 ${style.jam}`}>{kls.jam}</p>

                <div className="space-y-4 relative z-10">
                  <div className={`${style.box} p-4 rounded-xl backdrop-blur-xs`}>
                    <h4 className={`font-bold mb-1.5 ${style.heading}`}>Perlengkapan:</h4>
                    <p className={`text-sm leading-relaxed ${style.body}`}>{kls.perlengkapan}</p>
                  </div>
                  <div className={`${style.box} p-4 rounded-xl backdrop-blur-xs`}>
                    <h4 className={`font-bold mb-1.5 ${style.heading}`}>Seragam (Senin-Rabu):</h4>
                    <ul className={`text-sm space-y-1 ${style.body}`}>
                      <li>
                        <strong>Putra:</strong> {kls.seragamSeninRabuPutra}
                      </li>
                      <li>
                        <strong>Putri:</strong> {kls.seragamSeninRabuPutri}
                      </li>
                    </ul>
                  </div>
                  <div className={`${style.box} p-4 rounded-xl backdrop-blur-xs`}>
                    <h4 className={`font-bold mb-1.5 ${style.heading}`}>Seragam (Kamis-Jum&apos;at):</h4>
                    <ul className={`text-sm space-y-1 ${style.body}`}>
                      <li>
                        <strong>Putra:</strong> {kls.seragamKamisJumatPutra}
                      </li>
                      <li>
                        <strong>Putri:</strong> {kls.seragamKamisJumatPutri}
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function MateriSection({ config }: { config: HomePageConfig }) {
  const { materi } = config;
  return (
    <section id="materi" className="py-20 px-4 md:px-6 bg-emerald-900 text-white">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">{materi.judul}</h2>
          <p className="text-emerald-200 max-w-2xl mx-auto">{materi.subjudul}</p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {materi.items.map((item, idx) => {
            const titleColor = MATERI_TITLE_COLORS[item.aksenWarna] ?? "text-amber-400";
            return (
              <div
                key={idx}
                className="bg-emerald-800/50 border border-emerald-700/50 rounded-3xl p-8 hover:bg-emerald-800 transition-colors shadow-lg"
              >
                <h3 className={`text-2xl font-bold mb-4 flex items-center gap-2 ${titleColor}`}>
                  <BookOpen className="w-6 h-6" /> {item.namaKelas}
                </h3>
                <ul className="space-y-4 text-emerald-50 leading-relaxed">
                  {item.poin.map((pt, pIdx) => (
                    <li key={pIdx} className="flex items-start gap-3">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function AlurKbmSection({ config }: { config: HomePageConfig }) {
  const { alurKbm } = config;
  return (
    <section id="proses" className="py-20 px-4 md:px-6 bg-white">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">{alurKbm.judul}</h2>
          <p className="text-slate-500 max-w-2xl mx-auto">{alurKbm.subjudul}</p>
        </div>

        <div className="relative">
          <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-slate-200 hidden md:block -translate-x-1/2" />
          <div className="space-y-10">
            {alurKbm.steps.map((step, idx) => {
              const isLeft = idx % 2 === 0;
              return (
                <div
                  key={idx}
                  className="flex flex-col md:flex-row items-center md:justify-between w-full relative"
                >
                  {isLeft ? (
                    <>
                      <div className="w-full md:w-5/12 flex justify-end md:text-right mb-3 md:mb-0">
                        <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 w-full hover:border-emerald-500 transition-colors shadow-xs">
                          <h4 className="text-lg font-bold text-slate-900 mb-2">
                            <span className="md:hidden text-emerald-600 mr-1.5">{idx + 1}.</span>
                            {step.judul}
                          </h4>
                          <p className="text-sm text-slate-600 leading-relaxed">{step.deskripsi}</p>
                        </div>
                      </div>
                      <div className="hidden md:flex w-10 h-10 bg-emerald-500 rounded-full border-4 border-white shadow shrink-0 items-center justify-center text-white font-bold z-10">
                        {idx + 1}
                      </div>
                      <div className="md:w-5/12 hidden md:block" />
                    </>
                  ) : (
                    <>
                      <div className="md:w-5/12 hidden md:block" />
                      <div className="hidden md:flex w-10 h-10 bg-emerald-500 rounded-full border-4 border-white shadow shrink-0 items-center justify-center text-white font-bold z-10">
                        {idx + 1}
                      </div>
                      <div className="w-full md:w-5/12 flex justify-start mb-3 md:mb-0">
                        <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 w-full hover:border-emerald-500 transition-colors shadow-xs">
                          <h4 className="text-lg font-bold text-slate-900 mb-2">
                            <span className="md:hidden text-emerald-600 mr-1.5">{idx + 1}.</span>
                            {step.judul}
                          </h4>
                          <p className="text-sm text-slate-600 leading-relaxed">{step.deskripsi}</p>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function FooterSection({ config, profil, isPreview }: SectionProps) {
  const { kontakFooter } = config;
  const waUrl = buildWaUrl(kontakFooter.nomorWhatsapp);

  return (
    <footer className="bg-slate-950 text-white pt-16 pb-10 border-t-4 border-emerald-500">
      <div className="max-w-6xl mx-auto px-4 md:px-6">
        <div className="grid md:grid-cols-2 gap-12 mb-12">
          <div>
            <div className="flex items-center gap-3 mb-5">
              <BrandLogoMark
                urlLogo={profil.urlLogo}
                namaRumahQuran={profil.namaRumahQuran}
                boxClassName="w-12 h-12 bg-emerald-600 rounded-xl flex items-center justify-center overflow-hidden"
                iconClassName="w-7 h-7"
              />
              <h2 className="text-2xl font-bold">{profil.namaRumahQuran}</h2>
            </div>
            <p className="text-slate-400 mb-6 leading-relaxed max-w-sm">
              {kontakFooter.deskripsiLembaga}
            </p>
            <div className="flex items-center gap-3">
              <PreviewSafeLink
                href={waUrl}
                isPreview={isPreview}
                target="_blank"
                rel="noreferrer"
                className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center hover:bg-emerald-500 transition-colors text-slate-300 hover:text-white"
              >
                <MessageCircle className="w-5 h-5" />
              </PreviewSafeLink>
              {kontakFooter.instagramUrl && (
                <PreviewSafeLink
                  href={kontakFooter.instagramUrl}
                  isPreview={isPreview}
                  target="_blank"
                  rel="noreferrer"
                  className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center hover:bg-emerald-500 transition-colors text-slate-300 hover:text-white"
                >
                  <Camera className="w-5 h-5" />
                </PreviewSafeLink>
              )}
              {kontakFooter.tiktokUrl && (
                <PreviewSafeLink
                  href={kontakFooter.tiktokUrl}
                  isPreview={isPreview}
                  target="_blank"
                  rel="noreferrer"
                  className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center hover:bg-emerald-500 transition-colors text-slate-300 hover:text-white"
                >
                  <Monitor className="w-5 h-5" />
                </PreviewSafeLink>
              )}
            </div>
          </div>

          <div className="flex flex-col md:items-end justify-center">
            <div className="space-y-3 w-full md:w-72">
              <PreviewSafeLink
                href="/login"
                isPreview={isPreview}
                className="flex items-center justify-between gap-4 px-5 py-3.5 bg-slate-900 border border-slate-800 rounded-xl hover:border-emerald-500 transition-colors group"
              >
                <span className="font-medium text-slate-300 group-hover:text-white text-sm">
                  Login Pengurus / Dashboard
                </span>
                <ArrowRight className="w-4 h-4 text-emerald-500" />
              </PreviewSafeLink>
              <PreviewSafeLink
                href={profil.isPsbAktif ? "/psb" : waUrl}
                isPreview={isPreview}
                target={profil.isPsbAktif ? undefined : "_blank"}
                rel={profil.isPsbAktif ? undefined : "noreferrer"}
                className="flex items-center justify-between gap-4 px-5 py-3.5 bg-emerald-600 rounded-xl hover:bg-emerald-500 transition-colors"
              >
                <span className="font-semibold text-white text-sm">
                  {profil.isPsbAktif ? "Pendaftaran Santri (PSB)" : "Hubungi Admin"}
                </span>
                {profil.isPsbAktif ? (
                  <ArrowRight className="w-4 h-4 text-white" />
                ) : (
                  <MessageCircle className="w-4 h-4 text-white" />
                )}
              </PreviewSafeLink>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-800 pt-6 flex flex-col md:flex-row items-center justify-between text-slate-500 text-sm">
          <p>
            &copy; {new Date().getFullYear()} {profil.namaRumahQuran}. All rights reserved.
          </p>
          {kontakFooter.kotaLokasi && (
            <p className="mt-2 md:mt-0 flex items-center gap-1">
              Dibuat dengan <Heart className="w-4 h-4 text-emerald-500" /> di {kontakFooter.kotaLokasi}
            </p>
          )}
        </div>
      </div>
    </footer>
  );
}

export function renderHomeBodySection(
  sectionKey: Exclude<HomeSectionKey, "hero">,
  props: SectionProps
) {
  switch (sectionKey) {
    case "aksesCepat":
      return <AksesCepatSection key="aksesCepat" {...props} />;
    case "sambutan":
      return <SambutanSection key="sambutan" {...props} />;
    case "visiPilar":
      return <VisiPilarSection key="visiPilar" config={props.config} />;
    case "jadwalKbm":
      return <JadwalKbmSection key="jadwalKbm" config={props.config} />;
    case "materi":
      return <MateriSection key="materi" config={props.config} />;
    case "alurKbm":
      return <AlurKbmSection key="alurKbm" config={props.config} />;
    case "footer":
      return <FooterSection key="footer" {...props} />;
    default:
      return null;
  }
}
