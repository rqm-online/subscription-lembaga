"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownLeft,
  Bell,
  BellRing,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GraduationCap,
  ShieldAlert,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  AdminNotifCategory,
  AdminNotifItem,
  DashboardNotificationsOverview,
  FonnteHealthStatus,
} from "@/lib/admin-notifications";
import {
  areAllFeaturesLocked,
  isFeatureLocked,
  KEUANGAN_FEATURE_KEYS,
  type FeatureKey,
} from "@/lib/features";

type FilterCategory = "semua" | AdminNotifCategory;

const CATEGORY_TABS: { id: FilterCategory; label: string }[] = [
  { id: "semua", label: "Semua" },
  { id: "keuangan", label: "Keuangan & Kas" },
  { id: "santri_psb", label: "Santri & PSB" },
  { id: "perizinan", label: "Perizinan" },
  { id: "guru", label: "Guru" },
  { id: "sistem", label: "Sistem & Fonnte" },
];

function getCategoryMeta(kategori: AdminNotifCategory) {
  switch (kategori) {
    case "keuangan":
      return {
        label: "Keuangan",
        Icon: Wallet,
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        iconWrapClass: "bg-emerald-100 text-emerald-700",
      };
    case "santri_psb":
      return {
        label: "Santri & PSB",
        Icon: Users,
        badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
        iconWrapClass: "bg-blue-100 text-blue-700",
      };
    case "perizinan":
      return {
        label: "Perizinan",
        Icon: CalendarClock,
        badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
        iconWrapClass: "bg-amber-100 text-amber-700",
      };
    case "guru":
      return {
        label: "Guru",
        Icon: GraduationCap,
        badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
        iconWrapClass: "bg-blue-100 text-blue-800",
      };
    case "sistem":
    default:
      return {
        label: "Sistem",
        Icon: AlertTriangle,
        badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
        iconWrapClass: "bg-rose-100 text-rose-700",
      };
  }
}

export function FonnteAlertBanner({
  fonnteStatus,
  lockedFeatures = [],
}: {
  fonnteStatus: FonnteHealthStatus;
  lockedFeatures?: FeatureKey[];
}) {
  const canOpenSettings = !isFeatureLocked(lockedFeatures, "system.pengaturan");
  if (fonnteStatus.state === "exhausted") {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-rose-100 text-rose-700 shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <p className="font-semibold text-sm text-rose-800">
              Token WhatsApp Fonnte Habis (0 Kuota)
            </p>
            <p className="text-xs text-rose-700 mt-0.5 leading-relaxed">
              {fonnteStatus.tokenName
                ? `Token aktif "${fonnteStatus.tokenName}" kehabisan kuota. `
                : "Semua token Fonnte telah habis. "}
              Pesan otomatis absensi, PSB, izin, dan pembayaran ke wali santri tidak dapat terkirim sampai kuota diisi atau token baru diaktifkan.
            </p>
          </div>
        </div>
        {canOpenSettings && (
          <Link href="/pengaturan" className="shrink-0">
            <Button
              size="sm"
              variant="destructive"
              className="h-9 text-xs font-semibold rounded-xl whitespace-nowrap"
            >
              Buka Pengaturan Fonnte
              <ChevronRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </Link>
        )}
      </div>
    );
  }

  if (fonnteStatus.state === "low") {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <p className="font-semibold text-sm text-amber-800">
              Kuota Token Fonnte Menipis ({fonnteStatus.quota ?? 0} Pesan Tersisa)
            </p>
            <p className="text-xs text-amber-700 mt-0.5 leading-relaxed">
              Token {fonnteStatus.tokenName ? `"${fonnteStatus.tokenName}"` : "aktif"} sudah menyentuh batas peringatan (≤ 50 pesan). Segera isi ulang kuota atau siapkan token cadangan di Pengaturan agar pengiriman WhatsApp tidak terputus.
            </p>
          </div>
        </div>
        {canOpenSettings && (
          <Link href="/pengaturan" className="shrink-0">
            <Button
              size="sm"
              variant="outline"
              className="h-9 text-xs font-semibold rounded-xl border-amber-200 bg-white text-amber-800 hover:bg-amber-100 whitespace-nowrap"
            >
              Cek Pengaturan Token
              <ChevronRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </Link>
        )}
      </div>
    );
  }

  if (fonnteStatus.state === "unconfigured" && fonnteStatus.isMessagingEnabled) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <p className="font-semibold text-sm text-amber-800">
              Belum Ada Token Fonnte Terdaftar
            </p>
            <p className="text-xs text-amber-700 mt-0.5">
              Fitur pesan WhatsApp otomatis aktif, tetapi belum ada token Fonnte yang disimpan.
            </p>
          </div>
        </div>
        {canOpenSettings && (
          <Link href="/pengaturan" className="shrink-0">
            <Button
              size="sm"
              variant="outline"
              className="h-9 text-xs font-semibold rounded-xl border-amber-200 bg-white text-amber-800 whitespace-nowrap"
            >
              Atur Token Fonnte
              <ChevronRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </Link>
        )}
      </div>
    );
  }

  if (fonnteStatus.state === "error" && fonnteStatus.isMessagingEnabled) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <p className="font-semibold text-sm text-amber-800">
              Status Kuota Fonnte Tidak Dapat Diperiksa
            </p>
            <p className="text-xs text-amber-700 mt-0.5">
              {fonnteStatus.reason || "Gagal terhubung ke server API Fonnte."}
            </p>
          </div>
        </div>
        {canOpenSettings && (
          <Link href="/pengaturan" className="shrink-0">
            <Button
              size="sm"
              variant="outline"
              className="h-9 text-xs font-semibold rounded-xl border-amber-200 bg-white text-amber-800 whitespace-nowrap"
            >
              Periksa Token
              <ChevronRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </Link>
        )}
      </div>
    );
  }

  return null;
}

function formatRupiah(nominal: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(Math.floor(nominal || 0))}`;
}

export function DashboardHighlightsBanner({
  overview,
  onMarkRead,
  lockedFeatures = [],
}: {
  overview: DashboardNotificationsOverview;
  onMarkRead: (id: string) => Promise<void> | void;
  lockedFeatures?: FeatureKey[];
}) {
  const router = useRouter();
  const { santriHighlight, keuanganHighlight } = overview;

  const canPsb = !isFeatureLocked(lockedFeatures, "db.psb");
  const canSantri = !isFeatureLocked(lockedFeatures, "db.santri");
  const canPrivat = !isFeatureLocked(lockedFeatures, "db.santri_privat");
  const showSantriCard = canPsb || canSantri || canPrivat;

  const canPembayaran = !isFeatureLocked(lockedFeatures, "keuangan.pembayaran");
  const canBukuKas = !isFeatureLocked(lockedFeatures, "keuangan.buku_kas");
  const canTopup = !isFeatureLocked(lockedFeatures, "keuangan.topup");
  const canTabungan = !isFeatureLocked(lockedFeatures, "keuangan.tabungan");
  const canWakaf = !isFeatureLocked(lockedFeatures, "keuangan.wakaf");
  const canKeuPrivat = !isFeatureLocked(lockedFeatures, "keuangan.privat");
  const showKeuanganCard = !areAllFeaturesLocked(lockedFeatures, KEUANGAN_FEATURE_KEYS);

  if (!showSantriCard && !showKeuanganCard) {
    return null;
  }

  const openItem = async (id: string, tautan: string, isRead: boolean) => {
    if (!isRead) {
      await onMarkRead(id);
    }
    router.push(tautan);
  };

  const santriSubParts: string[] = [];
  if (canSantri) santriSubParts.push(`${santriHighlight.totalSantriAktif} Santri Aktif`);
  if (canPrivat) santriSubParts.push(`${santriHighlight.totalSantriPrivatAktif} Privat`);
  if (canPsb) santriSubParts.push(`${santriHighlight.totalPendaftarMenunggu} Antrean PSB`);

  return (
    <div
      className={`grid grid-cols-1 ${
        showSantriCard && showKeuanganCard ? "lg:grid-cols-2" : "lg:grid-cols-1"
      } gap-4`}
    >
      {/* Kartu Sorotan 1: Santri Terdaftar & PSB */}
      {showSantriCard && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Notifikasi Santri Terdaftar{canPsb ? " & PSB" : ""}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {santriSubParts.join(" • ")}
                  </p>
                </div>
              </div>
              {canPsb &&
                (santriHighlight.pendaftarBelumDibaca > 0 ||
                  santriHighlight.totalPendaftarMenunggu > 0) && (
                  <Link
                    href="/admin-psb"
                    className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 hover:opacity-85"
                  >
                    {santriHighlight.pendaftarBelumDibaca > 0
                      ? `${santriHighlight.pendaftarBelumDibaca} PSB Baru`
                      : `${santriHighlight.totalPendaftarMenunggu} Menunggu PSB`}
                  </Link>
                )}
            </div>

            <div className="mt-3 space-y-1.5">
              {santriHighlight.latestRegistrations.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-2">
                  Belum ada catatan pendaftaran santri terbaru.
                </p>
              ) : (
                santriHighlight.latestRegistrations.slice(0, 3).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openItem(item.id, item.tautan, item.isRead)}
                    className={`w-full text-left rounded-xl border px-3 py-2 transition-colors flex items-start justify-between gap-2 ${
                      item.isRead
                        ? "bg-slate-50 border-slate-200 hover:bg-slate-100"
                        : "bg-blue-50 border-blue-200 hover:opacity-90"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {!item.isRead && (
                          <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {item.judul}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 truncate mt-0.5">
                        {item.pesan}
                      </p>
                    </div>
                    <span className="text-[10px] text-slate-500 shrink-0 whitespace-nowrap mt-0.5">
                      {item.waktuWib}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          {(canPsb || canSantri) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              {canPsb && (
                <Link
                  href="/admin-psb"
                  className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center"
                >
                  Buka Pendaftaran PSB <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                </Link>
              )}
              {canSantri && (
                <Link
                  href="/santri"
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center"
                >
                  Lihat Data Santri <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      {/* Kartu Sorotan 2: Uang Masuk (Kas, Iuran/Infaq, Tabungan, Donasi, Privat) */}
      {showKeuanganCard && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                  <ArrowDownLeft className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Notifikasi Uang Masuk ({keuanganHighlight.bulanIniLabel} WIB)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Total pemasukan tercatat bulan ini:{" "}
                    <span className="font-bold text-emerald-700">
                      {formatRupiah(keuanganHighlight.totalUangMasukBulanIni)}
                    </span>
                  </p>
                </div>
              </div>
              {canTopup && keuanganHighlight.pendingVerifikasiTotal > 0 && (
                <Link
                  href="/admin-keuangan/top-up"
                  className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:opacity-85"
                >
                  {keuanganHighlight.pendingVerifikasiTotal} Menunggu Verifikasi
                </Link>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
              {canPembayaran && (
                <>
                  <span className="px-2 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-slate-700">
                    Kas: {formatRupiah(keuanganHighlight.rincianBulanIni.kas)}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-slate-700">
                    Infaq/Iuran: {formatRupiah(keuanganHighlight.rincianBulanIni.infaq)}
                  </span>
                </>
              )}
              {canBukuKas && (
                <span className="px-2 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-slate-700">
                  Buku Kas: {formatRupiah(keuanganHighlight.rincianBulanIni.bukuKasMasuk)}
                </span>
              )}
              {canWakaf && keuanganHighlight.rincianBulanIni.donasi > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-slate-700">
                  Donasi: {formatRupiah(keuanganHighlight.rincianBulanIni.donasi)}
                </span>
              )}
              {canKeuPrivat && keuanganHighlight.rincianBulanIni.privat > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-slate-50 border border-slate-200 text-slate-700">
                  Privat: {formatRupiah(keuanganHighlight.rincianBulanIni.privat)}
                </span>
              )}
              {canTabungan && keuanganHighlight.totalSetoranTabunganBulanIni > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                  Tabungan: {formatRupiah(keuanganHighlight.totalSetoranTabunganBulanIni)}
                </span>
              )}
            </div>

            <div className="mt-3 space-y-1.5">
              {keuanganHighlight.latestInflows.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-2">
                  Belum ada transaksi uang masuk terbaru yang tercatat.
                </p>
              ) : (
                keuanganHighlight.latestInflows.slice(0, 3).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openItem(item.id, item.tautan, item.isRead)}
                    className={`w-full text-left rounded-xl border px-3 py-2 transition-colors flex items-start justify-between gap-2 ${
                      item.isRead
                        ? "bg-slate-50 border-slate-200 hover:bg-slate-100"
                        : "bg-emerald-50 border-emerald-200 hover:opacity-90"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {!item.isRead && (
                          <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {item.judul}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 truncate mt-0.5">
                        {item.pesan}
                      </p>
                    </div>
                    <span className="text-[10px] text-slate-500 shrink-0 whitespace-nowrap mt-0.5">
                      {item.waktuWib}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          {(canPembayaran || canBukuKas) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              {canPembayaran && (
                <Link
                  href="/admin-keuangan/pembayaran"
                  className="text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center"
                >
                  Pembayaran Kas / Iuran <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                </Link>
              )}
              {canBukuKas && (
                <Link
                  href="/admin-keuangan/buku-kas"
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center"
                >
                  Lihat Buku Kas <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AdminNotificationCenter({
  overview,
  isOpen,
  onToggleOpen,
  onMarkRead,
  onMarkAllRead,
  lockedFeatures = [],
}: {
  overview: DashboardNotificationsOverview;
  isOpen: boolean;
  onToggleOpen: () => void;
  onMarkRead: (id: string) => Promise<void> | void;
  onMarkAllRead: () => Promise<void> | void;
  lockedFeatures?: FeatureKey[];
}) {
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] = useState<FilterCategory>("semua");
  const [isMarkingAll, setIsMarkingAll] = useState(false);

  const visibleTabs = useMemo(() => {
    const allKeuanganLocked = areAllFeaturesLocked(lockedFeatures, KEUANGAN_FEATURE_KEYS);
    const allSantriLocked =
      isFeatureLocked(lockedFeatures, "db.psb") &&
      isFeatureLocked(lockedFeatures, "db.santri") &&
      isFeatureLocked(lockedFeatures, "db.santri_privat");
    const izinLocked = isFeatureLocked(lockedFeatures, "laporan.perizinan");
    const guruLocked = isFeatureLocked(lockedFeatures, "db.guru");
    return CATEGORY_TABS.filter((tab) => {
      if (tab.id === "keuangan" && allKeuanganLocked) return false;
      if (tab.id === "santri_psb" && allSantriLocked) return false;
      if (tab.id === "perizinan" && izinLocked) return false;
      if (tab.id === "guru" && guruLocked) return false;
      return true;
    });
  }, [lockedFeatures]);

  const pendingItems = useMemo(() => {
    const { pendingCounts } = overview;
    return [
      {
        key: "psb",
        label: "Pendaftar PSB Baru",
        count: pendingCounts.unreadPsb,
        href: "/admin-psb",
        pillClass: "bg-blue-50 text-blue-700 border-blue-200",
        locked: isFeatureLocked(lockedFeatures, "db.psb"),
      },
      {
        key: "topup",
        label: "Verifikasi Pembayaran / Top-Up",
        count: pendingCounts.pendingTopup,
        href: "/admin-keuangan/top-up",
        pillClass: "bg-amber-50 text-amber-800 border-amber-200",
        locked: isFeatureLocked(lockedFeatures, "keuangan.topup"),
      },
      {
        key: "donasi",
        label: "Verifikasi Donasi",
        count: pendingCounts.pendingDonasi,
        href: "/admin-keuangan/donasi",
        pillClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        locked: isFeatureLocked(lockedFeatures, "keuangan.wakaf"),
      },
      {
        key: "pesanan",
        label: "Pesanan Kebutuhan",
        count: pendingCounts.pendingPesanan,
        href: "/admin-keuangan/katalog",
        pillClass: "bg-amber-50 text-amber-700 border-amber-200",
        locked: isFeatureLocked(lockedFeatures, "keuangan.katalog"),
      },
      {
        key: "kontrak",
        label: "Kontrak Guru Menunggu TTD",
        count: pendingCounts.pendingKontrak,
        href: "/admin-guru",
        pillClass: "bg-blue-50 text-blue-800 border-blue-200",
        locked: isFeatureLocked(lockedFeatures, "db.guru"),
      },
    ].filter((item) => !item.locked && item.count > 0);
  }, [overview, lockedFeatures]);

  const totalPendingCount = useMemo(
    () => pendingItems.reduce((sum, item) => sum + item.count, 0),
    [pendingItems]
  );

  const filteredNotifications = useMemo(() => {
    if (selectedCategory === "semua") return overview.notifications;
    return overview.notifications.filter((n) => n.kategori === selectedCategory);
  }, [overview.notifications, selectedCategory]);

  const unreadByCategory = useMemo(() => {
    const counts: Record<FilterCategory, number> = {
      semua: overview.unreadCount,
      keuangan: 0,
      santri_psb: 0,
      perizinan: 0,
      guru: 0,
      sistem: 0,
    };
    for (const item of overview.notifications) {
      if (!item.isRead) {
        counts[item.kategori] = (counts[item.kategori] || 0) + 1;
      }
    }
    return counts;
  }, [overview]);

  const handleOpenNotif = async (item: AdminNotifItem) => {
    if (!item.isRead) {
      await onMarkRead(item.id);
    }
    if (item.tautan) {
      router.push(item.tautan);
    }
  };

  const handleMarkAll = async () => {
    if (overview.unreadCount === 0 || isMarkingAll) return;
    setIsMarkingAll(true);
    try {
      await onMarkAllRead();
    } finally {
      setIsMarkingAll(false);
    }
  };

  return (
    <section
      id="pusat-notifikasi"
      className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"
    >
      {/* Header Bar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
            {overview.unreadCount > 0 ? (
              <BellRing className="w-5 h-5" />
            ) : (
              <Bell className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                Pusat Notifikasi & Aktivitas Terbaru
              </h2>
              {overview.unreadCount > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                  {overview.unreadCount} Baru
                </span>
              )}
              {totalPendingCount > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                  {totalPendingCount} Perlu Tindakan
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantauan otomatis update santri, PSB, transaksi keuangan, izin, guru, dan kuota Fonnte (WIB).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center">
          {overview.unreadCount > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleMarkAll}
              disabled={isMarkingAll}
              className="h-8 text-xs rounded-lg border-slate-200"
            >
              <CheckCheck className="w-3.5 h-3.5 mr-1.5" />
              {isMarkingAll ? "Memproses..." : "Tandai Semua Dibaca"}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onToggleOpen}
            className="h-8 text-xs rounded-lg text-slate-600"
          >
            {isOpen ? (
              <>
                Sembunyikan <ChevronUp className="w-4 h-4 ml-1" />
              </>
            ) : (
              <>
                Tampilkan <ChevronDown className="w-4 h-4 ml-1" />
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Pending Action Strip — always visible when there are items waiting */}
      <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-600 mr-1">
          Perlu Tindakan:
        </span>
        {pendingItems.length > 0 ? (
          pendingItems.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-opacity hover:opacity-85 ${item.pillClass}`}
            >
              <span>{item.count}</span>
              <span>{item.label}</span>
              <ChevronRight className="w-3 h-3" />
            </Link>
          ))
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Check className="w-3 h-3" />
            Semua antrean verifikasi sudah ditangani
          </span>
        )}
      </div>

      {/* Expandable Notification Feed */}
      {isOpen && (
        <div className="p-4 sm:p-5 space-y-4">
          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {visibleTabs.map((tab) => {
              const active = selectedCategory === tab.id;
              const unreadTab = unreadByCategory[tab.id] || 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedCategory(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    active
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <span>{tab.label}</span>
                  {unreadTab > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {unreadTab}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Notification Feed List */}
          {filteredNotifications.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50">
              <Bell className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">
                Belum ada notifikasi pada kategori ini
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Setiap update santri, PSB, transaksi keuangan, izin, guru, dan kuota Fonnte akan muncul otomatis di sini.
              </p>
            </div>
          ) : (
            <div className="max-h-[340px] overflow-y-auto pr-1 space-y-2">
              {filteredNotifications.map((item) => {
                const meta = getCategoryMeta(item.kategori);
                const Icon = meta.Icon;

                return (
                  <div
                    key={item.id}
                    onClick={() => handleOpenNotif(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleOpenNotif(item);
                      }
                    }}
                    className={`group rounded-xl border p-3.5 transition-all flex items-start justify-between gap-3 cursor-pointer ${
                      item.isRead
                        ? "bg-white border-slate-200 hover:bg-slate-50"
                        : "bg-emerald-50 border-emerald-200 hover:opacity-95"
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`p-2 rounded-lg shrink-0 mt-0.5 ${meta.iconWrapClass}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {!item.isRead && (
                            <span
                              className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                              title="Belum dibaca"
                            />
                          )}
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {item.judul}
                          </p>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed break-words">
                          {item.pesan}
                        </p>
                        <div className="flex items-center gap-3 mt-1.5 text-[11px] text-slate-500">
                          <span>{item.waktuWib} WIB</span>
                          {item.tautan && (
                            <span className="font-medium text-emerald-700 inline-flex items-center group-hover:underline">
                              Buka Halaman <ChevronRight className="w-3 h-3 ml-0.5" />
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {!item.isRead && (
                      <button
                        type="button"
                        title="Tandai sudah dibaca"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkRead(item.id);
                        }}
                        className="shrink-0 p-1.5 rounded-lg border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-100 transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
