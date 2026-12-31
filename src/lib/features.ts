export type FeatureGroup =
  | "KIOSK"
  | "Database"
  | "Halaqah"
  | "Laporan"
  | "Mutabaah"
  | "Keuangan"
  | "System"
  | "Portal";

export type FeatureKey =
  | "kiosk.qr"
  | "kiosk.wajah"
  | "kiosk.manual"
  | "db.psb"
  | "db.santri"
  | "db.santri_privat"
  | "db.alumni"
  | "db.guru"
  | "halaqoh"
  | "laporan.hadir"
  | "laporan.belum_hadir"
  | "laporan.perizinan"
  | "laporan.rekap_bulanan"
  | "laporan.alpa"
  | "laporan.kafalah"
  | "laporan.poin"
  | "mutabaah.riwayat"
  | "mutabaah.progress"
  | "keuangan.monitoring"
  | "keuangan.pembayaran"
  | "keuangan.privat"
  | "keuangan.buku_kas"
  | "keuangan.topup"
  | "keuangan.tabungan"
  | "keuangan.katalog"
  | "keuangan.wakaf"
  | "system.halaman_depan"
  | "system.pengaturan"
  | "portal.ortu"
  | "portal.guru"
  | "portal.privat";

export interface FeatureDefinition {
  key: FeatureKey;
  label: string;
  group: FeatureGroup;
  description: string;
  href?: string;
}

export const FEATURE_REGISTRY: readonly FeatureDefinition[] = [
  // KIOSK
  { key: "kiosk.qr", label: "Pindai QR", group: "KIOSK", description: "Mesin absen scan QR santri dan guru", href: "/pindai-qr" },
  { key: "kiosk.wajah", label: "Pindai Wajah", group: "KIOSK", description: "Mesin absen pengenalan wajah", href: "/pindai-wajah" },
  { key: "kiosk.manual", label: "Absensi Manual", group: "KIOSK", description: "Input absen manual kiosk", href: "/absensi/manual" },

  // Database
  { key: "db.psb", label: "Hasil PSB", group: "Database", description: "Pendaftaran Santri Baru & cetak berkas", href: "/admin-psb" },
  { key: "db.santri", label: "Database Santri", group: "Database", description: "Data induk santri reguler & QR/Wajah", href: "/santri" },
  { key: "db.santri_privat", label: "Santri Privat", group: "Database", description: "Manajemen murid les/kelas privat", href: "/admin/santri-privat" },
  { key: "db.alumni", label: "Database Alumni", group: "Database", description: "Arsip santri lulus/alumni", href: "/alumni" },
  { key: "db.guru", label: "Data Pengurus/Guru", group: "Database", description: "HRIS guru, kontrak kerja & QR guru", href: "/admin-guru" },

  // Halaqah
  { key: "halaqoh", label: "Board Halaqah", group: "Halaqah", description: "Kelompok mengaji dan pembimbing", href: "/halaqoh" },

  // Laporan
  { key: "laporan.hadir", label: "Laporan Hadir", group: "Laporan", description: "Log kehadiran harian santri", href: "/laporan-absensi" },
  { key: "laporan.belum_hadir", label: "History Belum Hadir", group: "Laporan", description: "Santri belum scan + kirim WA pengingat", href: "/laporan-absensi/belum-hadir" },
  { key: "laporan.perizinan", label: "Laporan Perizinan", group: "Laporan", description: "Rekap izin dan sakit santri", href: "/laporan-absensi/perizinan" },
  { key: "laporan.rekap_bulanan", label: "Rekap Bulanan", group: "Laporan", description: "Matriks kehadiran bulanan", href: "/laporan-absensi/rekap-bulanan" },
  { key: "laporan.alpa", label: "Laporan Alpa", group: "Laporan", description: "Rekap ketidakhadiran tanpa keterangan", href: "/laporan-absensi/alpa" },
  { key: "laporan.kafalah", label: "Laporan Kafalah", group: "Laporan", description: "Hitung gaji/kafalah guru bulanan", href: "/admin-penggajian" },
  { key: "laporan.poin", label: "Poin Santri", group: "Laporan", description: "Catatan poin reward & punishment", href: "/poin" },

  // Mutabaah
  { key: "mutabaah.riwayat", label: "Riwayat Mutabaah", group: "Mutabaah", description: "Riwayat setoran mengaji & hafalan", href: "/dashboard/mutabaah" },
  { key: "mutabaah.progress", label: "Progress Mutabaah", group: "Mutabaah", description: "Grafik dan progres hafalan santri", href: "/dashboard/mutabaah-progress" },

  // Keuangan
  { key: "keuangan.monitoring", label: "Monitoring Pembayaran", group: "Keuangan", description: "Pantau status tagihan kas & infaq", href: "/admin-keuangan/monitoring" },
  { key: "keuangan.pembayaran", label: "Pembayaran (Kas/Iuran)", group: "Keuangan", description: "Terima pembayaran kas, infaq, & saudara", href: "/admin-keuangan/pembayaran" },
  { key: "keuangan.privat", label: "Tagihan Privat", group: "Keuangan", description: "Terbitkan & kelola tagihan kelas privat", href: "/admin-keuangan/privat" },
  { key: "keuangan.buku_kas", label: "Buku Kas Umum", group: "Keuangan", description: "Pemasukan & pengeluaran kas lembaga", href: "/admin-keuangan/buku-kas" },
  { key: "keuangan.topup", label: "Top-Up Saldo", group: "Keuangan", description: "Verifikasi transfer & QRIS masuk", href: "/admin-keuangan/top-up" },
  { key: "keuangan.tabungan", label: "Tabungan Santri", group: "Keuangan", description: "Setor dan tarik tabungan santri", href: "/admin-keuangan/tabungan" },
  { key: "keuangan.katalog", label: "Kebutuhan Santri", group: "Keuangan", description: "Katalog barang & pesanan santri", href: "/admin-keuangan/katalog" },
  { key: "keuangan.wakaf", label: "Wakaf", group: "Keuangan", description: "Program donasi & wakaf lembaga", href: "/admin-keuangan/donasi" },

  // System
  { key: "system.halaman_depan", label: "Halaman Depan", group: "System", description: "CMS tampilan landing page lembaga", href: "/admin-halaman-depan" },
  { key: "system.pengaturan", label: "Pengaturan", group: "System", description: "Profil lembaga, sesi, libur, WA, QRIS & tema", href: "/pengaturan" },

  // Portal Publik
  { key: "portal.ortu", label: "Portal Orang Tua", group: "Portal", description: "Akses wali santri (absen, izin, bayar)", href: "/portal-ortu" },
  { key: "portal.guru", label: "Portal Guru", group: "Portal", description: "Akses guru (kontrak, mutabaah, izin)", href: "/portal-guru" },
  { key: "portal.privat", label: "Portal Santri Privat", group: "Portal", description: "Akses murid kelas privat", href: "/portal-privat" },
] as const;

export const ALL_FEATURE_KEYS: FeatureKey[] = FEATURE_REGISTRY.map((f) => f.key);

export const FEATURE_BY_KEY: Record<FeatureKey, FeatureDefinition> = FEATURE_REGISTRY.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<FeatureKey, FeatureDefinition>
);

export const ROUTE_TO_FEATURE: Record<string, FeatureKey> = {
  "/pindai-qr": "kiosk.qr",
  "/pindai-wajah": "kiosk.wajah",
  "/absensi/manual": "kiosk.manual",
  "/admin-psb": "db.psb",
  "/santri": "db.santri",
  "/admin/santri-privat": "db.santri_privat",
  "/alumni": "db.alumni",
  "/admin-guru": "db.guru",
  "/halaqoh": "halaqoh",
  "/laporan-absensi": "laporan.hadir",
  "/laporan-absensi/belum-hadir": "laporan.belum_hadir",
  "/laporan-absensi/perizinan": "laporan.perizinan",
  "/laporan-absensi/rekap-bulanan": "laporan.rekap_bulanan",
  "/laporan-absensi/alpa": "laporan.alpa",
  "/admin-penggajian": "laporan.kafalah",
  "/poin": "laporan.poin",
  "/dashboard/mutabaah": "mutabaah.riwayat",
  "/dashboard/mutabaah-progress": "mutabaah.progress",
  "/admin-keuangan/monitoring": "keuangan.monitoring",
  "/admin-keuangan/pembayaran": "keuangan.pembayaran",
  "/admin-keuangan/privat": "keuangan.privat",
  "/admin-keuangan/buku-kas": "keuangan.buku_kas",
  "/admin-keuangan/top-up": "keuangan.topup",
  "/admin-keuangan/tabungan": "keuangan.tabungan",
  "/admin-keuangan/katalog": "keuangan.katalog",
  "/admin-keuangan/donasi": "keuangan.wakaf",
  "/admin-halaman-depan": "system.halaman_depan",
  "/pengaturan": "system.pengaturan",
};

export interface PackagePreset {
  id: string;
  label: string;
  description: string;
  lockedFeatures: FeatureKey[];
}

export const PACKAGE_PRESETS: PackagePreset[] = [
  {
    id: "full",
    label: "Full Paket (Semua Terbuka)",
    description: "Semua fitur absensi, keuangan, mutabaah, kelas privat, dan portal aktif.",
    lockedFeatures: [],
  },
  {
    id: "reguler_tanpa_privat",
    label: "Reguler (Tanpa Kelas Privat)",
    description: "Semua fitur aktif kecuali Santri Privat, Tagihan Privat, & Portal Privat.",
    lockedFeatures: ["db.santri_privat", "keuangan.privat", "portal.privat"],
  },
  {
    id: "absensi_dasar",
    label: "Absensi & Mutabaah Dasar",
    description: "Fokus absensi QR/Manual, Halaqoh, Laporan, & Mutabaah; modul Keuangan & Privat dikunci.",
    lockedFeatures: [
      "kiosk.wajah",
      "db.santri_privat",
      "laporan.kafalah",
      "keuangan.monitoring",
      "keuangan.pembayaran",
      "keuangan.privat",
      "keuangan.buku_kas",
      "keuangan.topup",
      "keuangan.tabungan",
      "keuangan.katalog",
      "keuangan.wakaf",
      "portal.privat",
    ],
  },
];

export function parseLockedFeatures(raw: string | null | undefined): FeatureKey[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const validSet = new Set<string>(ALL_FEATURE_KEYS);
    return parsed.filter((item): item is FeatureKey => typeof item === "string" && validSet.has(item));
  } catch {
    return [];
  }
}

export function isFeatureLocked(
  lockedFeaturesRaw: string | FeatureKey[] | null | undefined,
  feature: FeatureKey
): boolean {
  const list = Array.isArray(lockedFeaturesRaw)
    ? lockedFeaturesRaw
    : parseLockedFeatures(lockedFeaturesRaw);
  return list.includes(feature);
}

export function getFeatureForHref(href: string): FeatureKey | null {
  return ROUTE_TO_FEATURE[href] ?? null;
}

export const KEUANGAN_FEATURE_KEYS: readonly FeatureKey[] = [
  "keuangan.monitoring",
  "keuangan.pembayaran",
  "keuangan.privat",
  "keuangan.buku_kas",
  "keuangan.topup",
  "keuangan.tabungan",
  "keuangan.katalog",
  "keuangan.wakaf",
];

export const PORTAL_ORTU_KEUANGAN_FEATURES: readonly FeatureKey[] = [
  "keuangan.pembayaran",
  "keuangan.tabungan",
  "keuangan.topup",
];

export const KIOSK_FEATURE_ROUTES: readonly {
  feature: FeatureKey;
  href: string;
  label: string;
}[] = [
  { feature: "kiosk.qr", href: "/pindai-qr", label: "QR Code" },
  { feature: "kiosk.manual", href: "/absensi/manual", label: "Manual" },
  { feature: "kiosk.wajah", href: "/pindai-wajah", label: "Pindai Wajah" },
];

export function areAllFeaturesLocked(
  lockedFeaturesRaw: string | FeatureKey[] | null | undefined,
  features: readonly FeatureKey[]
): boolean {
  if (features.length === 0) return false;
  return features.every((f) => isFeatureLocked(lockedFeaturesRaw, f));
}

export function isAnyFeatureUnlocked(
  lockedFeaturesRaw: string | FeatureKey[] | null | undefined,
  features: readonly FeatureKey[]
): boolean {
  return features.some((f) => !isFeatureLocked(lockedFeaturesRaw, f));
}

export function getFirstUnlockedKioskPath(
  lockedFeaturesRaw: string | FeatureKey[] | null | undefined
): string | null {
  for (const item of KIOSK_FEATURE_ROUTES) {
    if (!isFeatureLocked(lockedFeaturesRaw, item.feature)) {
      return item.href;
    }
  }
  return null;
}

export function getFeatureForRoutePath(routePath: string | null | undefined): FeatureKey | null {
  if (!routePath) return null;
  const cleanPath = routePath.split("?")[0].split("#")[0];
  if (ROUTE_TO_FEATURE[cleanPath]) {
    return ROUTE_TO_FEATURE[cleanPath];
  }
  // Match sub-routes like /poin/123 or /admin-psb/123 or /l/<slug>/...
  const normalized = cleanPath.replace(/^\/l\/[^/]+/, "") || "/";
  if (ROUTE_TO_FEATURE[normalized]) {
    return ROUTE_TO_FEATURE[normalized];
  }
  let matchedRoute: string | null = null;
  let matchedFeature: FeatureKey | null = null;
  for (const [prefix, feature] of Object.entries(ROUTE_TO_FEATURE)) {
    if (normalized === prefix || normalized.startsWith(prefix + "/")) {
      if (!matchedRoute || prefix.length > matchedRoute.length) {
        matchedRoute = prefix;
        matchedFeature = feature;
      }
    }
  }
  if (matchedFeature) return matchedFeature;
  if (normalized === "/portal-ortu" || normalized.startsWith("/portal-ortu/")) return "portal.ortu";
  if (normalized === "/portal-guru" || normalized.startsWith("/portal-guru/")) return "portal.guru";
  if (normalized === "/portal-privat" || normalized.startsWith("/portal-privat/")) return "portal.privat";
  return null;
}
