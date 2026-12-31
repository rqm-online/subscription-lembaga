import { db } from "@/db";
import {
  fonnteTokens,
  guru,
  keuanganBukuKas,
  keuanganInfaq,
  keuanganKas,
  keuanganPrivat,
  keuanganTabungan,
  keuanganTopup,
  kontrakGuru,
  notifikasiAdmin,
  pendaftar,
  pengaturanHumas,
  pengaturanKeuangan,
  perizinanSantri,
  pesananKebutuhan,
  programDonasi,
  santri,
  santriPrivat,
  transaksiDonasi,
} from "@/db/schema";
import { formatDateTimeID, getWibDateParts, getWibMonthBounds } from "@/lib/date";
import {
  areAllFeaturesLocked,
  getFeatureForRoutePath,
  KEUANGAN_FEATURE_KEYS,
  type FeatureKey,
} from "@/lib/features";
import {
  and,
  between,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  like,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";

export const FONNTE_LOW_QUOTA_THRESHOLD = 50;

export type AdminNotifCategory =
  | "keuangan"
  | "santri_psb"
  | "perizinan"
  | "guru"
  | "sistem";

export interface AdminNotifItem {
  id: string;
  kategori: AdminNotifCategory;
  judul: string;
  pesan: string;
  tautan: string | null;
  isRead: boolean;
  createdAtMs: number;
  waktuWib: string;
}

export interface FonnteHealthStatus {
  state: "ok" | "low" | "exhausted" | "unconfigured" | "error";
  quota: number | null;
  tokenName: string | null;
  isMessagingEnabled: boolean;
  reason?: string;
}

export interface PendingActionCounts {
  unreadPsb: number;
  pendingTopup: number;
  pendingDonasi: number;
  pendingPesanan: number;
  pendingKontrak: number;
}

export interface SantriRegistrationHighlight {
  totalSantriAktif: number;
  totalSantriPrivatAktif: number;
  totalPendaftarMenunggu: number;
  pendaftarBelumDibaca: number;
  latestRegistrations: {
    id: string;
    judul: string;
    pesan: string;
    waktuWib: string;
    tautan: string;
    isRead: boolean;
  }[];
}

export interface KeuanganInflowHighlight {
  bulanIniLabel: string;
  totalUangMasukBulanIni: number;
  totalSetoranTabunganBulanIni: number;
  rincianBulanIni: {
    kas: number;
    infaq: number;
    bukuKasMasuk: number;
    donasi: number;
    privat: number;
  };
  pendingVerifikasiTotal: number;
  latestInflows: {
    id: string;
    judul: string;
    pesan: string;
    waktuWib: string;
    tautan: string;
    isRead: boolean;
  }[];
}

export interface DashboardNotificationsOverview {
  notifications: AdminNotifItem[];
  unreadCount: number;
  pendingCounts: PendingActionCounts;
  fonnteStatus: FonnteHealthStatus;
  santriHighlight: SantriRegistrationHighlight;
  keuanganHighlight: KeuanganInflowHighlight;
}

let adminNotifTableReadyPromise: Promise<void> | null = null;

export async function ensureAdminNotifTable(): Promise<void> {
  if (!adminNotifTableReadyPromise) {
    adminNotifTableReadyPromise = (async () => {
      await db.run(
        sql`CREATE TABLE IF NOT EXISTS notifikasi_admin (
          id text PRIMARY KEY NOT NULL,
          kategori text NOT NULL,
          judul text NOT NULL,
          pesan text NOT NULL,
          tautan text,
          is_read integer DEFAULT 0 NOT NULL,
          id_cabang text,
          created_at integer NOT NULL
        )`
      );
      await db.run(
        sql`CREATE INDEX IF NOT EXISTS idx_notifikasi_admin_created ON notifikasi_admin (created_at)`
      );
      await db.run(
        sql`CREATE INDEX IF NOT EXISTS idx_notifikasi_admin_read_created ON notifikasi_admin (is_read, created_at)`
      );
    })().catch((err) => {
      adminNotifTableReadyPromise = null;
      throw err;
    });
  }
  await adminNotifTableReadyPromise;
}

export async function logAdminNotification(input: {
  kategori: AdminNotifCategory;
  judul: string;
  pesan: string;
  tautan?: string | null;
  idCabang?: string | null;
}): Promise<void> {
  try {
    await ensureAdminNotifTable();
    await db.insert(notifikasiAdmin).values({
      id: uuidv4(),
      kategori: input.kategori,
      judul: input.judul,
      pesan: input.pesan,
      tautan: input.tautan ?? null,
      isRead: false,
      idCabang: input.idCabang ?? null,
      createdAt: new Date(),
    });
  } catch (error) {
    console.error("[ADMIN_NOTIF_LOG_ERROR]", error);
  }
}

async function logFonnteAlertIfNeeded(
  judulPrefix: string,
  judul: string,
  pesan: string,
  idCabang: string | null = null
): Promise<void> {
  try {
    await ensureAdminNotifTable();
    const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);
    const conds = [
      eq(notifikasiAdmin.kategori, "sistem"),
      like(notifikasiAdmin.judul, `${judulPrefix}%`),
      gte(notifikasiAdmin.createdAt, twelveHoursAgo),
    ];
    if (idCabang) {
      conds.push(eq(notifikasiAdmin.idCabang, idCabang));
    }
    const existing = await db
      .select({ id: notifikasiAdmin.id })
      .from(notifikasiAdmin)
      .where(and(...conds))
      .limit(1);

    if (existing.length === 0) {
      await logAdminNotification({
        kategori: "sistem",
        judul,
        pesan,
        tautan: "/pengaturan",
        idCabang,
      });
    }
  } catch (error) {
    console.error("[FONNTE_NOTIF_DEDUPE_ERROR]", error);
  }
}

export async function checkActiveFonnteHealth(
  enforcedCabang: string | null = null
): Promise<FonnteHealthStatus> {
  try {
    const [[humas], allTokens] = await Promise.all([
      db
        .select({ isAktif: pengaturanHumas.isAktif })
        .from(pengaturanHumas)
        .where(enforcedCabang ? eq(pengaturanHumas.idCabang, enforcedCabang) : undefined)
        .limit(1),
      db
        .select()
        .from(fonnteTokens)
        .where(enforcedCabang ? eq(fonnteTokens.idCabang, enforcedCabang) : undefined),
    ]);

    const isMessagingEnabled = Boolean(humas?.isAktif);

    if (allTokens.length === 0) {
      return {
        state: "unconfigured",
        quota: null,
        tokenName: null,
        isMessagingEnabled,
      };
    }

    const activeToken =
      allTokens.find((t) => t.isActive && !t.isExhausted) ??
      allTokens.find((t) => !t.isExhausted) ??
      null;

    if (!activeToken) {
      await logFonnteAlertIfNeeded(
        "Token Fonnte Habis",
        "Token Fonnte Habis",
        "Semua token WhatsApp Fonnte sudah habis. Segera isi ulang atau aktifkan token baru di Pengaturan.",
        enforcedCabang
      );
      return {
        state: "exhausted",
        quota: 0,
        tokenName: null,
        isMessagingEnabled,
      };
    }

    const res = await fetch("https://api.fonnte.com/device", {
      method: "POST",
      headers: { Authorization: activeToken.token },
      signal: AbortSignal.timeout(1500),
    });

    const data = (await res.json()) as {
      status?: boolean;
      quota?: number | string;
      reason?: string;
    };

    if (!data.status) {
      return {
        state: "error",
        quota: null,
        tokenName: activeToken.name,
        isMessagingEnabled,
        reason: data.reason || "Gagal terhubung ke API Fonnte",
      };
    }

    const parsedQuota =
      data.quota !== undefined && data.quota !== null ? Number(data.quota) : NaN;

    if (!Number.isFinite(parsedQuota)) {
      return {
        state: "ok",
        quota: null,
        tokenName: activeToken.name,
        isMessagingEnabled,
      };
    }

    if (parsedQuota <= 0) {
      await logFonnteAlertIfNeeded(
        "Token Fonnte Habis",
        `Token Fonnte Habis (${activeToken.name})`,
        `Sisa kuota token ${activeToken.name} adalah 0 pesan. Pesan otomatis WA tidak dapat dikirim sampai kuota diisi atau token diganti.`,
        enforcedCabang
      );
      return {
        state: "exhausted",
        quota: 0,
        tokenName: activeToken.name,
        isMessagingEnabled,
      };
    }

    if (parsedQuota <= FONNTE_LOW_QUOTA_THRESHOLD) {
      await logFonnteAlertIfNeeded(
        "Kuota Fonnte Menipis",
        `Kuota Fonnte Menipis (${activeToken.name})`,
        `Sisa kuota token WhatsApp Fonnte "${activeToken.name}" tersisa ${parsedQuota} pesan (batas peringatan ${FONNTE_LOW_QUOTA_THRESHOLD}).`,
        enforcedCabang
      );
      return {
        state: "low",
        quota: parsedQuota,
        tokenName: activeToken.name,
        isMessagingEnabled,
      };
    }

    return {
      state: "ok",
      quota: parsedQuota,
      tokenName: activeToken.name,
      isMessagingEnabled,
    };
  } catch (error: unknown) {
    return {
      state: "error",
      quota: null,
      tokenName: null,
      isMessagingEnabled: false,
      reason: error instanceof Error ? error.message : "Gagal memeriksa status Fonnte",
    };
  }
}

const formatIdr = (nominal: number) =>
  new Intl.NumberFormat("id-ID").format(Math.floor(nominal || 0));

const NON_INFLOW_TITLE_KEYWORDS = [
  "dihapus",
  "ditolak",
  "dibatalkan",
  "pengeluaran",
  "penarikan",
  "tagihan privat diterbitkan",
];

function isInflowOrPendingKeuanganNotif(item: AdminNotifItem): boolean {
  if (item.kategori !== "keuangan") return false;
  const lower = item.judul.toLowerCase();
  return !NON_INFLOW_TITLE_KEYWORDS.some((kw) => lower.includes(kw));
}

async function syncInitialAdminNotifsIfEmpty(): Promise<void> {
  try {
    const anyRow = await db
      .select({ id: notifikasiAdmin.id })
      .from(notifikasiAdmin)
      .limit(1);
    if (anyRow.length > 0) return;

    const [
      psbList,
      santriPrivatList,
      kasList,
      infaqList,
      topupList,
      bukuKasList,
      tabunganList,
      donasiList,
      privatList,
      izinList,
    ] = await Promise.all([
      db
        .select()
        .from(pendaftar)
        .orderBy(desc(pendaftar.tanggalDaftar))
        .limit(8),
      db
        .select()
        .from(santriPrivat)
        .orderBy(desc(santriPrivat.createdAt))
        .limit(5),
      db
        .select({
          id: keuanganKas.id,
          bulan: keuanganKas.bulan,
          tahun: keuanganKas.tahun,
          nominal: keuanganKas.nominal,
          tanggalBayar: keuanganKas.tanggalBayar,
          namaSantri: santri.namaLengkap,
          idCabang: santri.idCabang,
        })
        .from(keuanganKas)
        .innerJoin(santri, eq(keuanganKas.idSantri, santri.id))
        .where(eq(keuanganKas.status, "lunas"))
        .orderBy(desc(keuanganKas.tanggalBayar))
        .limit(5),
      db
        .select({
          id: keuanganInfaq.id,
          bulan: keuanganInfaq.bulan,
          tahun: keuanganInfaq.tahun,
          nominal: keuanganInfaq.nominal,
          tanggalBayar: keuanganInfaq.tanggalBayar,
          namaSantri: santri.namaLengkap,
          idCabang: santri.idCabang,
        })
        .from(keuanganInfaq)
        .innerJoin(santri, eq(keuanganInfaq.idSantri, santri.id))
        .where(eq(keuanganInfaq.status, "lunas"))
        .orderBy(desc(keuanganInfaq.tanggalBayar))
        .limit(5),
      db
        .select({
          id: keuanganTopup.id,
          nominal: keuanganTopup.nominal,
          metode: keuanganTopup.metode,
          status: keuanganTopup.status,
          tanggalAjuan: keuanganTopup.tanggalAjuan,
          namaSantri: santri.namaLengkap,
          idCabang: santri.idCabang,
        })
        .from(keuanganTopup)
        .innerJoin(santri, eq(keuanganTopup.idSantri, santri.id))
        .orderBy(desc(keuanganTopup.tanggalAjuan))
        .limit(5),
      db
        .select()
        .from(keuanganBukuKas)
        .where(eq(keuanganBukuKas.jenis, "pemasukan"))
        .orderBy(desc(keuanganBukuKas.tanggal))
        .limit(5),
      db
        .select({
          id: keuanganTabungan.id,
          nominal: keuanganTabungan.nominal,
          keterangan: keuanganTabungan.keterangan,
          tanggal: keuanganTabungan.tanggal,
          namaSantri: santri.namaLengkap,
          idCabang: santri.idCabang,
        })
        .from(keuanganTabungan)
        .innerJoin(santri, eq(keuanganTabungan.idSantri, santri.id))
        .where(inArray(keuanganTabungan.jenis, ["setor", "topup"]))
        .orderBy(desc(keuanganTabungan.tanggal))
        .limit(5),
      db
        .select({
          id: transaksiDonasi.id,
          nominal: transaksiDonasi.nominal,
          status: transaksiDonasi.status,
          waktuDibuat: transaksiDonasi.waktuDibuat,
          waktuVerifikasi: transaksiDonasi.waktuVerifikasi,
          namaSantri: santri.namaLengkap,
          idCabang: santri.idCabang,
          judulProgram: programDonasi.judul,
        })
        .from(transaksiDonasi)
        .innerJoin(santri, eq(transaksiDonasi.idSantri, santri.id))
        .leftJoin(programDonasi, eq(transaksiDonasi.idProgram, programDonasi.id))
        .orderBy(desc(transaksiDonasi.waktuDibuat))
        .limit(5),
      db
        .select({
          id: keuanganPrivat.id,
          bulan: keuanganPrivat.bulan,
          tahun: keuanganPrivat.tahun,
          nominalTagihan: keuanganPrivat.nominalTagihan,
          tanggalLunas: keuanganPrivat.tanggalLunas,
          namaSantri: santriPrivat.namaLengkap,
          idCabang: santriPrivat.idCabang,
        })
        .from(keuanganPrivat)
        .leftJoin(santriPrivat, eq(keuanganPrivat.idSantriPrivat, santriPrivat.id))
        .where(eq(keuanganPrivat.status, "lunas"))
        .orderBy(desc(keuanganPrivat.tanggalLunas))
        .limit(3),
      db
        .select({
          id: perizinanSantri.id,
          kategori: perizinanSantri.kategori,
          tanggalMulai: perizinanSantri.tanggalMulai,
          tanggalSelesai: perizinanSantri.tanggalSelesai,
          waktuPengajuan: perizinanSantri.waktuPengajuan,
          namaSantri: santri.namaLengkap,
          idCabang: santri.idCabang,
        })
        .from(perizinanSantri)
        .innerJoin(santri, eq(perizinanSantri.idSantri, santri.id))
        .orderBy(desc(perizinanSantri.waktuPengajuan))
        .limit(5),
    ]);

    const seedRows: (typeof notifikasiAdmin.$inferInsert)[] = [];

    for (const p of psbList) {
      seedRows.push({
        id: `seed-psb-${p.id}`,
        kategori: "santri_psb",
        judul:
          p.status === "ditolak"
            ? "Pendaftar PSB Ditolak"
            : p.status === "diterima"
              ? "Pendaftar PSB Diterima"
              : "Pendaftar PSB Baru",
        pesan: `${p.namaLengkap.trim()} (${p.jenjangSekolah || "Calon Santri"}) terdaftar via formulir PSB.`,
        tautan: "/admin-psb",
        isRead: p.status !== "menunggu" ? true : Boolean(p.isRead),
        idCabang: p.idCabang ?? null,
        createdAt: p.tanggalDaftar,
      });
    }

    for (const sp of santriPrivatList) {
      seedRows.push({
        id: `seed-sprivat-${sp.id}`,
        kategori: "santri_psb",
        judul: "Santri Privat Terdaftar",
        pesan: `${sp.namaLengkap} terdaftar sebagai santri kelas privat.`,
        tautan: "/admin/santri-privat",
        isRead: true,
        idCabang: sp.idCabang ?? null,
        createdAt: sp.createdAt ?? new Date(),
      });
    }

    for (const k of kasList) {
      seedRows.push({
        id: `seed-kas-${k.id}`,
        kategori: "keuangan",
        judul: "Uang Masuk Kas",
        pesan: `Uang masuk kas dari ${k.namaSantri} (${String(k.bulan).padStart(2, "0")}/${k.tahun}) sebesar Rp ${formatIdr(k.nominal)}.`,
        tautan: "/admin-keuangan/pembayaran",
        isRead: true,
        idCabang: k.idCabang ?? null,
        createdAt: k.tanggalBayar ?? new Date(),
      });
    }

    for (const inf of infaqList) {
      seedRows.push({
        id: `seed-infaq-${inf.id}`,
        kategori: "keuangan",
        judul: "Uang Masuk Iuran / Infaq",
        pesan: `Uang masuk iuran/infaq dari ${inf.namaSantri} (${String(inf.bulan).padStart(2, "0")}/${inf.tahun}) sebesar Rp ${formatIdr(inf.nominal)}.`,
        tautan: "/admin-keuangan/pembayaran",
        isRead: true,
        idCabang: inf.idCabang ?? null,
        createdAt: inf.tanggalBayar ?? new Date(),
      });
    }

    for (const tp of topupList) {
      const isPending = tp.status === "pending";
      seedRows.push({
        id: `seed-topup-${tp.id}`,
        kategori: "keuangan",
        judul: isPending
          ? "Ajuan Pembayaran / Top-Up Baru"
          : tp.status === "berhasil"
            ? "Uang Masuk Top-Up / Pembayaran Disetujui"
            : "Ajuan Top-Up / Pembayaran Ditolak",
        pesan: `${tp.namaSantri} — Rp ${formatIdr(tp.nominal)} (${tp.metode || "Transfer"}).`,
        tautan: "/admin-keuangan/top-up",
        isRead: !isPending,
        idCabang: tp.idCabang ?? null,
        createdAt: tp.tanggalAjuan,
      });
    }

    for (const bk of bukuKasList) {
      seedRows.push({
        id: `seed-bukukas-${bk.id}`,
        kategori: "keuangan",
        judul: "Uang Masuk Buku Kas",
        pesan: `Uang masuk (${bk.kategori}) sebesar Rp ${formatIdr(bk.nominal)}${bk.keterangan ? ` — ${bk.keterangan}` : ""}.`,
        tautan: "/admin-keuangan/buku-kas",
        isRead: true,
        idCabang: bk.idCabang ?? null,
        createdAt: bk.tanggal,
      });
    }

    for (const tb of tabunganList) {
      seedRows.push({
        id: `seed-tabungan-${tb.id}`,
        kategori: "keuangan",
        judul: "Uang Masuk Tabungan Santri",
        pesan: `Setoran tabungan ${tb.namaSantri} sebesar Rp ${formatIdr(tb.nominal)}${tb.keterangan ? ` (${tb.keterangan})` : ""}.`,
        tautan: "/admin-keuangan/tabungan",
        isRead: true,
        idCabang: tb.idCabang ?? null,
        createdAt: tb.tanggal,
      });
    }

    for (const dn of donasiList) {
      const isWaiting = dn.status === "menunggu";
      seedRows.push({
        id: `seed-donasi-${dn.id}`,
        kategori: "keuangan",
        judul: isWaiting
          ? "Donasi / Wakaf Menunggu Verifikasi"
          : dn.status === "terverifikasi"
            ? "Uang Masuk Donasi / Wakaf"
            : "Donasi Dibatalkan",
        pesan: `${dn.namaSantri} — Rp ${formatIdr(dn.nominal)} (${dn.judulProgram || "Program Donasi"}).`,
        tautan: "/admin-keuangan/donasi",
        isRead: !isWaiting,
        idCabang: dn.idCabang ?? null,
        createdAt: dn.waktuVerifikasi ?? dn.waktuDibuat,
      });
    }

    for (const pr of privatList) {
      seedRows.push({
        id: `seed-privat-${pr.id}`,
        kategori: "keuangan",
        judul: "Uang Masuk Tagihan Privat",
        pesan: `Uang masuk les privat ${pr.namaSantri || "Santri"} (${String(pr.bulan).padStart(2, "0")}/${pr.tahun}) sebesar Rp ${formatIdr(pr.nominalTagihan)}.`,
        tautan: "/admin-keuangan/privat",
        isRead: true,
        idCabang: pr.idCabang ?? null,
        createdAt: pr.tanggalLunas ?? new Date(),
      });
    }

    for (const iz of izinList) {
      const diffDays = Math.max(
        1,
        Math.round(
          (new Date(iz.tanggalSelesai).getTime() -
            new Date(iz.tanggalMulai).getTime()) /
            (1000 * 60 * 60 * 24)
        ) + 1
      );
      seedRows.push({
        id: `seed-izin-${iz.id}`,
        kategori: "perizinan",
        judul: `Pengajuan ${iz.kategori}`,
        pesan: `${iz.namaSantri} mengajukan ${iz.kategori.toLowerCase()} selama ${diffDays} hari.`,
        tautan: "/laporan-absensi/perizinan",
        isRead: true,
        idCabang: iz.idCabang ?? null,
        createdAt: iz.waktuPengajuan,
      });
    }

    if (seedRows.length > 0) {
      await db.insert(notifikasiAdmin).values(seedRows).onConflictDoNothing();
    }
  } catch (error) {
    console.error("[INITIAL_ADMIN_NOTIF_SYNC_ERROR]", error);
  }
}

export async function getDashboardNotificationsOverview(
  enforcedCabang: string | null = null,
  lockedFeatures: FeatureKey[] = []
): Promise<DashboardNotificationsOverview> {
  const lockedSet = new Set<FeatureKey>(lockedFeatures);
  const allKeuanganLocked = areAllFeaturesLocked(lockedFeatures, KEUANGAN_FEATURE_KEYS);
  const isNotifAllowed = (item: { kategori: AdminNotifCategory; tautan: string | null }): boolean => {
    const routeFeature = getFeatureForRoutePath(item.tautan);
    if (routeFeature && lockedSet.has(routeFeature)) return false;
    if (item.kategori === "keuangan" && allKeuanganLocked) return false;
    if (item.kategori === "perizinan" && lockedSet.has("laporan.perizinan")) return false;
    if (item.kategori === "guru" && lockedSet.has("db.guru")) return false;
    if (
      item.kategori === "santri_psb" &&
      lockedSet.has("db.psb") &&
      lockedSet.has("db.santri") &&
      lockedSet.has("db.santri_privat")
    ) {
      return false;
    }
    return true;
  };
  const wibNow = getWibDateParts();
  const bulanIniLabel = `${String(wibNow.month).padStart(2, "0")}/${wibNow.year}`;

  try {
    await ensureAdminNotifTable();
    await syncInitialAdminNotifsIfEmpty();

    const { start: monthStart, end: monthEnd } = getWibMonthBounds(
      wibNow.month,
      wibNow.year
    );

    const notifCondition = enforcedCabang
      ? eq(notifikasiAdmin.idCabang, enforcedCabang)
      : undefined;

    const topupQuery = enforcedCabang
      ? db
          .select({ id: keuanganTopup.id })
          .from(keuanganTopup)
          .innerJoin(santri, eq(keuanganTopup.idSantri, santri.id))
          .where(and(eq(keuanganTopup.status, "pending"), eq(santri.idCabang, enforcedCabang)))
      : db
          .select({ id: keuanganTopup.id })
          .from(keuanganTopup)
          .where(eq(keuanganTopup.status, "pending"));

    const donasiPendingQuery = enforcedCabang
      ? db
          .select({ id: transaksiDonasi.id })
          .from(transaksiDonasi)
          .innerJoin(santri, eq(transaksiDonasi.idSantri, santri.id))
          .where(and(eq(transaksiDonasi.status, "menunggu"), eq(santri.idCabang, enforcedCabang)))
      : db
          .select({ id: transaksiDonasi.id })
          .from(transaksiDonasi)
          .where(eq(transaksiDonasi.status, "menunggu"));

    const pesananQuery = enforcedCabang
      ? db
          .select({ id: pesananKebutuhan.id })
          .from(pesananKebutuhan)
          .innerJoin(santri, eq(pesananKebutuhan.idSantri, santri.id))
          .where(and(eq(pesananKebutuhan.status, "menunggu"), eq(santri.idCabang, enforcedCabang)))
      : db
          .select({ id: pesananKebutuhan.id })
          .from(pesananKebutuhan)
          .where(eq(pesananKebutuhan.status, "menunggu"));

    const santriAktifQuery = enforcedCabang
      ? db
          .select({ id: santri.id })
          .from(santri)
          .where(and(eq(santri.statusSantri, "aktif"), eq(santri.idCabang, enforcedCabang)))
      : db
          .select({ id: santri.id })
          .from(santri)
          .where(eq(santri.statusSantri, "aktif"));

    const kasBulanIniQuery = enforcedCabang
      ? db
          .select({
            nominal: keuanganKas.nominal,
            idTagihan: keuanganKas.idTagihan,
            metodeBayar: keuanganKas.metodeBayar,
          })
          .from(keuanganKas)
          .innerJoin(santri, eq(keuanganKas.idSantri, santri.id))
          .where(
            and(
              eq(keuanganKas.bulan, wibNow.month),
              eq(keuanganKas.tahun, wibNow.year),
              eq(keuanganKas.status, "lunas"),
              eq(santri.idCabang, enforcedCabang)
            )
          )
      : db
          .select({
            nominal: keuanganKas.nominal,
            idTagihan: keuanganKas.idTagihan,
            metodeBayar: keuanganKas.metodeBayar,
          })
          .from(keuanganKas)
          .where(
            and(
              eq(keuanganKas.bulan, wibNow.month),
              eq(keuanganKas.tahun, wibNow.year),
              eq(keuanganKas.status, "lunas")
            )
          );

    const infaqBulanIniQuery = enforcedCabang
      ? db
          .select({
            nominal: keuanganInfaq.nominal,
            idTagihan: keuanganInfaq.idTagihan,
            metodeBayar: keuanganInfaq.metodeBayar,
          })
          .from(keuanganInfaq)
          .innerJoin(santri, eq(keuanganInfaq.idSantri, santri.id))
          .where(
            and(
              eq(keuanganInfaq.bulan, wibNow.month),
              eq(keuanganInfaq.tahun, wibNow.year),
              eq(keuanganInfaq.status, "lunas"),
              eq(santri.idCabang, enforcedCabang)
            )
          )
      : db
          .select({
            nominal: keuanganInfaq.nominal,
            idTagihan: keuanganInfaq.idTagihan,
            metodeBayar: keuanganInfaq.metodeBayar,
          })
          .from(keuanganInfaq)
          .where(
            and(
              eq(keuanganInfaq.bulan, wibNow.month),
              eq(keuanganInfaq.tahun, wibNow.year),
              eq(keuanganInfaq.status, "lunas")
            )
          );

    const donasiBulanIniQuery = enforcedCabang
      ? db
          .select({ nominal: transaksiDonasi.nominal })
          .from(transaksiDonasi)
          .innerJoin(santri, eq(transaksiDonasi.idSantri, santri.id))
          .where(
            and(
              eq(transaksiDonasi.status, "terverifikasi"),
              between(transaksiDonasi.waktuVerifikasi, monthStart, monthEnd),
              eq(santri.idCabang, enforcedCabang)
            )
          )
      : db
          .select({ nominal: transaksiDonasi.nominal })
          .from(transaksiDonasi)
          .where(
            and(
              eq(transaksiDonasi.status, "terverifikasi"),
              between(transaksiDonasi.waktuVerifikasi, monthStart, monthEnd)
            )
          );

    const tabunganBulanIniQuery = enforcedCabang
      ? db
          .select({ nominal: keuanganTabungan.nominal })
          .from(keuanganTabungan)
          .innerJoin(santri, eq(keuanganTabungan.idSantri, santri.id))
          .where(
            and(
              inArray(keuanganTabungan.jenis, ["setor", "topup"]),
              between(keuanganTabungan.tanggal, monthStart, monthEnd),
              eq(santri.idCabang, enforcedCabang)
            )
          )
      : db
          .select({ nominal: keuanganTabungan.nominal })
          .from(keuanganTabungan)
          .where(
            and(
              inArray(keuanganTabungan.jenis, ["setor", "topup"]),
              between(keuanganTabungan.tanggal, monthStart, monthEnd)
            )
          );

    const [
      fonnteStatus,
      notifRows,
      unreadCountRows,
      psbAllWaitingRows,
      topupRows,
      donasiRows,
      pesananRows,
      kontrakRows,
      santriAktifRows,
      santriPrivatRows,
      tagihanList,
      kasBulanIniRows,
      infaqBulanIniRows,
      bukuKasMasukRows,
      donasiBulanIniRows,
      privatBulanIniRows,
      tabunganBulanIniRows,
    ] = await Promise.all([
      checkActiveFonnteHealth(enforcedCabang),
      db
        .select()
        .from(notifikasiAdmin)
        .where(notifCondition)
        .orderBy(desc(notifikasiAdmin.createdAt))
        .limit(50),
      db
        .select({ id: notifikasiAdmin.id })
        .from(notifikasiAdmin)
        .where(
          notifCondition
            ? and(eq(notifikasiAdmin.isRead, false), notifCondition)
            : eq(notifikasiAdmin.isRead, false)
        ),
      db
        .select({
          id: pendaftar.id,
          isRead: pendaftar.isRead,
        })
        .from(pendaftar)
        .where(
          enforcedCabang
            ? and(
                ne(pendaftar.status, "diterima"),
                ne(pendaftar.status, "ditolak"),
                eq(pendaftar.idCabang, enforcedCabang)
              )
            : and(ne(pendaftar.status, "diterima"), ne(pendaftar.status, "ditolak"))
        ),
      topupQuery,
      donasiPendingQuery,
      pesananQuery,
      enforcedCabang
        ? db
            .select({ id: kontrakGuru.id })
            .from(kontrakGuru)
            .innerJoin(guru, eq(kontrakGuru.idGuru, guru.id))
            .where(and(eq(kontrakGuru.statusKontrak, "menunggu_ttd"), eq(guru.idCabang, enforcedCabang)))
        : db
            .select({ id: kontrakGuru.id })
            .from(kontrakGuru)
            .where(eq(kontrakGuru.statusKontrak, "menunggu_ttd")),
      santriAktifQuery,
      db
        .select({ id: santriPrivat.id })
        .from(santriPrivat)
        .where(
          enforcedCabang
            ? and(eq(santriPrivat.statusSantri, "aktif"), eq(santriPrivat.idCabang, enforcedCabang))
            : eq(santriPrivat.statusSantri, "aktif")
        ),
      db
        .select()
        .from(pengaturanKeuangan)
        .where(enforcedCabang ? eq(pengaturanKeuangan.idCabang, enforcedCabang) : undefined),
      kasBulanIniQuery,
      infaqBulanIniQuery,
      db
        .select({ nominal: keuanganBukuKas.nominal })
        .from(keuanganBukuKas)
        .where(
          enforcedCabang
            ? and(
                eq(keuanganBukuKas.jenis, "pemasukan"),
                between(keuanganBukuKas.tanggal, monthStart, monthEnd),
                eq(keuanganBukuKas.idCabang, enforcedCabang)
              )
            : and(
                eq(keuanganBukuKas.jenis, "pemasukan"),
                between(keuanganBukuKas.tanggal, monthStart, monthEnd)
              )
        ),
      donasiBulanIniQuery,
      enforcedCabang
        ? db
            .select({ nominalTagihan: keuanganPrivat.nominalTagihan })
            .from(keuanganPrivat)
            .innerJoin(santriPrivat, eq(keuanganPrivat.idSantriPrivat, santriPrivat.id))
            .where(
              and(
                eq(keuanganPrivat.bulan, wibNow.month),
                eq(keuanganPrivat.tahun, wibNow.year),
                eq(keuanganPrivat.status, "lunas"),
                eq(santriPrivat.idCabang, enforcedCabang)
              )
            )
        : db
            .select({ nominalTagihan: keuanganPrivat.nominalTagihan })
            .from(keuanganPrivat)
            .where(
              and(
                eq(keuanganPrivat.bulan, wibNow.month),
                eq(keuanganPrivat.tahun, wibNow.year),
                eq(keuanganPrivat.status, "lunas")
              )
            ),
      tabunganBulanIniQuery,
    ]);

    const rawNotifications: AdminNotifItem[] = notifRows.map((row) => {
      const cat = row.kategori as AdminNotifCategory;
      const validCategory: AdminNotifCategory = [
        "keuangan",
        "santri_psb",
        "perizinan",
        "guru",
        "sistem",
      ].includes(cat)
        ? cat
        : "sistem";

      return {
        id: row.id,
        kategori: validCategory,
        judul: row.judul,
        pesan: row.pesan,
        tautan: row.tautan ?? null,
        isRead: Boolean(row.isRead),
        createdAtMs: new Date(row.createdAt).getTime(),
        waktuWib: formatDateTimeID(row.createdAt),
      };
    });

    const notifications = rawNotifications.filter(isNotifAllowed);

    // Hitung total uang masuk bulan ini dengan logika identik Buku Kas (hindari double-count potong_saldo)
    const tagihanKas = tagihanList.find(
      (t) =>
        (t.kode || "").startsWith("KAS_BULANAN") ||
        t.namaPembayaran.toLowerCase().includes("kas")
    );
    const tagihanInfaq = tagihanList.find(
      (t) =>
        (t.kode || "").startsWith("INFAQ_BULANAN") ||
        t.namaPembayaran.toLowerCase().includes("infaq")
    );

    let kasMasuk = 0;
    let infaqMasuk = 0;

    for (const row of kasBulanIniRows) {
      if (row.metodeBayar === "potong_saldo") continue;
      if (tagihanInfaq && row.idTagihan === tagihanInfaq.id) {
        infaqMasuk += row.nominal;
      } else {
        kasMasuk += row.nominal;
      }
    }

    for (const row of infaqBulanIniRows) {
      if (row.metodeBayar === "potong_saldo") continue;
      if (tagihanKas && row.idTagihan === tagihanKas.id) {
        kasMasuk += row.nominal;
      } else {
        infaqMasuk += row.nominal;
      }
    }

    const kasMasukMasked = lockedSet.has("keuangan.pembayaran") ? 0 : kasMasuk;
    const infaqMasukMasked = lockedSet.has("keuangan.pembayaran") ? 0 : infaqMasuk;
    const bukuKasMasukRaw = bukuKasMasukRows.reduce((sum, r) => sum + r.nominal, 0);
    const bukuKasMasuk = lockedSet.has("keuangan.buku_kas") ? 0 : bukuKasMasukRaw;
    const donasiMasukRaw = donasiBulanIniRows.reduce((sum, d) => sum + d.nominal, 0);
    const donasiMasuk = lockedSet.has("keuangan.wakaf") ? 0 : donasiMasukRaw;
    const privatMasukRaw = privatBulanIniRows.reduce(
      (sum, r) => sum + r.nominalTagihan,
      0
    );
    const privatMasuk = lockedSet.has("keuangan.privat") ? 0 : privatMasukRaw;
    const totalSetoranTabunganRaw = tabunganBulanIniRows.reduce(
      (sum, r) => sum + r.nominal,
      0
    );
    const totalSetoranTabunganBulanIni = lockedSet.has("keuangan.tabungan")
      ? 0
      : totalSetoranTabunganRaw;
    const totalUangMasukBulanIni =
      kasMasukMasked + infaqMasukMasked + bukuKasMasuk + donasiMasuk + privatMasuk;

    const latestRegistrations = notifications
      .filter((n) => n.kategori === "santri_psb")
      .slice(0, 4)
      .map((n) => ({
        id: n.id,
        judul: n.judul,
        pesan: n.pesan,
        waktuWib: n.waktuWib,
        tautan: n.tautan || "/admin-psb",
        isRead: n.isRead,
      }));

    const latestInflows = allKeuanganLocked
      ? []
      : notifications
          .filter(isInflowOrPendingKeuanganNotif)
          .slice(0, 4)
          .map((n) => ({
            id: n.id,
            judul: n.judul,
            pesan: n.pesan,
            waktuWib: n.waktuWib,
            tautan: n.tautan || "/admin-keuangan/buku-kas",
            isRead: n.isRead,
          }));

    const unreadPsbCount = lockedSet.has("db.psb")
      ? 0
      : psbAllWaitingRows.filter((p) => !p.isRead).length;
    const pendingTopupCount = lockedSet.has("keuangan.topup") ? 0 : topupRows.length;
    const pendingDonasiCount = lockedSet.has("keuangan.wakaf") ? 0 : donasiRows.length;
    const pendingPesananCount = lockedSet.has("keuangan.katalog") ? 0 : pesananRows.length;
    const pendingKontrakCount = lockedSet.has("db.guru") ? 0 : kontrakRows.length;

    const filteredUnreadCount = lockedFeatures.length > 0
      ? notifications.filter((n) => !n.isRead).length
      : unreadCountRows.length;

    return {
      notifications,
      unreadCount: filteredUnreadCount,
      pendingCounts: {
        unreadPsb: unreadPsbCount,
        pendingTopup: pendingTopupCount,
        pendingDonasi: pendingDonasiCount,
        pendingPesanan: pendingPesananCount,
        pendingKontrak: pendingKontrakCount,
      },
      fonnteStatus,
      santriHighlight: {
        totalSantriAktif: lockedSet.has("db.santri") ? 0 : santriAktifRows.length,
        totalSantriPrivatAktif: lockedSet.has("db.santri_privat") ? 0 : santriPrivatRows.length,
        totalPendaftarMenunggu: lockedSet.has("db.psb") ? 0 : psbAllWaitingRows.length,
        pendaftarBelumDibaca: unreadPsbCount,
        latestRegistrations,
      },
      keuanganHighlight: {
        bulanIniLabel,
        totalUangMasukBulanIni,
        totalSetoranTabunganBulanIni,
        rincianBulanIni: {
          kas: kasMasukMasked,
          infaq: infaqMasukMasked,
          bukuKasMasuk,
          donasi: donasiMasuk,
          privat: privatMasuk,
        },
        pendingVerifikasiTotal:
          pendingTopupCount + pendingDonasiCount + pendingPesananCount,
        latestInflows,
      },
    };
  } catch (error) {
    console.error("[DASHBOARD_NOTIFS_ERROR]", error);
    return {
      notifications: [],
      unreadCount: 0,
      pendingCounts: {
        unreadPsb: 0,
        pendingTopup: 0,
        pendingDonasi: 0,
        pendingPesanan: 0,
        pendingKontrak: 0,
      },
      fonnteStatus: {
        state: "error",
        quota: null,
        tokenName: null,
        isMessagingEnabled: false,
      },
      santriHighlight: {
        totalSantriAktif: 0,
        totalSantriPrivatAktif: 0,
        totalPendaftarMenunggu: 0,
        pendaftarBelumDibaca: 0,
        latestRegistrations: [],
      },
      keuanganHighlight: {
        bulanIniLabel,
        totalUangMasukBulanIni: 0,
        totalSetoranTabunganBulanIni: 0,
        rincianBulanIni: {
          kas: 0,
          infaq: 0,
          bukuKasMasuk: 0,
          donasi: 0,
          privat: 0,
        },
        pendingVerifikasiTotal: 0,
        latestInflows: [],
      },
    };
  }
}

export async function markAdminNotifRead(
  id: string,
  enforcedCabang: string | null = null
): Promise<void> {
  await ensureAdminNotifTable();
  const cabangCondition = enforcedCabang
    ? eq(notifikasiAdmin.idCabang, enforcedCabang)
    : undefined;
  await db
    .update(notifikasiAdmin)
    .set({ isRead: true })
    .where(
      cabangCondition
        ? and(eq(notifikasiAdmin.id, id), cabangCondition)
        : eq(notifikasiAdmin.id, id)
    );
}

export async function markAllAdminNotifsRead(
  enforcedCabang: string | null = null
): Promise<void> {
  await ensureAdminNotifTable();
  const cabangCondition = enforcedCabang
    ? eq(notifikasiAdmin.idCabang, enforcedCabang)
    : undefined;
  if (cabangCondition) {
    await db
      .update(notifikasiAdmin)
      .set({ isRead: true })
      .where(cabangCondition);
  } else {
    await db.update(notifikasiAdmin).set({ isRead: true });
  }
}
