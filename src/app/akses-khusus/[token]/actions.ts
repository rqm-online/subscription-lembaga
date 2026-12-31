"use server";

import { db } from "@/db";
import {
  account,
  cabang,
  guru,
  pengaturanAbsensiGlobal,
  pengaturanHariAktif,
  pengaturanProfil,
  riwayatLangganan,
  santri,
  session as sessionTable,
  user,
} from "@/db/schema";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";
import fs from "fs";
import path from "path";
import { hashPassword } from "better-auth/crypto";
import { createClient } from "@libsql/client";
import { auth } from "@/lib/auth";
import { getAdminSession, isHeadAdmin, requireAdminAction } from "@/lib/auth-guard";
import { validateSuperadminGateToken } from "@/lib/superadmin-gate";
import { ALL_FEATURE_KEYS, parseLockedFeatures, type FeatureKey } from "@/lib/features";
import { evaluateTenantLicense, slugifyLembagaName } from "@/lib/tenant";
import {
  decryptInfraSecret,
  encryptInfraSecret,
  tryDecryptInfraSecret,
  validateRemoteDbUrl,
  validateVercelDeployHookUrl,
  validateWebUrl,
} from "@/lib/infra-crypto";
import {
  pushSchemaAndSeedToRemoteTurso,
  triggerDeployHookWebhook,
  type DeployHookResult,
  type PushTursoResult,
} from "@/lib/turso-provisioner";
import {
  createGithubRepoFromTemplate,
  pushProjectToGithubRepo,
  type GitHubPushResult,
  type GitHubTemplateCreateResult,
} from "@/lib/github-provisioner";

async function assertSuperadminGate(gateToken: string) {
  if (!validateSuperadminGateToken(gateToken)) {
    throw new Error("Akses pintu rahasia tidak valid.");
  }
  return await requireAdminAction({ headAdminOnly: true });
}

export async function verifySuperadminLogin(gateToken: string): Promise<{
  allowed: boolean;
  error?: string;
}> {
  if (!validateSuperadminGateToken(gateToken)) {
    return { allowed: false, error: "Akses tidak valid." };
  }
  const session = await getAdminSession();
  if (!session) {
    return { allowed: false, error: "Sesi gagal dibuat." };
  }
  if (!isHeadAdmin(session)) {
    await auth.api.signOut({ headers: await headers() });
    return { allowed: false, error: "Akun ini bukan Superadmin." };
  }
  return { allowed: true };
}

export async function signOutSuperadmin() {
  await auth.api.signOut({ headers: await headers() });
  return { success: true };
}

async function syncRemoteTurso(
  existing: {
    id: string;
    slug: string | null;
    dbUrl: string | null;
    dbTokenEncrypted: string | null;
  } | null | undefined,
  fn: (remoteClient: ReturnType<typeof createClient>) => Promise<void>
): Promise<{ remoteSynced: boolean; remoteWarning?: string }> {
  if (!existing?.dbUrl) {
    return { remoteSynced: false };
  }
  const dec = tryDecryptInfraSecret(existing.dbTokenEncrypted);
  if (dec.failed) {
    return {
      remoteSynced: false,
      remoteWarning:
        "DB Pusat tersimpan, namun token Turso gagal didekripsi (cek BETTER_AUTH_SECRET).",
    };
  }
  try {
    const remoteClient = createClient({
      url: existing.dbUrl,
      ...(dec.value ? { authToken: dec.value } : {}),
    });
    try {
      await fn(remoteClient);
      return { remoteSynced: true };
    } finally {
      remoteClient.close();
    }
  } catch (remoteErr: unknown) {
    return {
      remoteSynced: false,
      remoteWarning:
        remoteErr instanceof Error
          ? `DB Pusat tersimpan, namun sinkronisasi ke Turso lembaga gagal: ${remoteErr.message}`
          : "DB Pusat tersimpan, namun sinkronisasi ke Turso lembaga gagal.",
    };
  }
}

export interface LembagaOverviewItem {
  id: string;
  namaCabang: string;
  slug: string;
  jenisLembaga: string;
  alamat: string | null;
  isAktif: boolean;
  fiturTerkunci: FeatureKey[];
  tipeLisensi: "lifetime" | "subscription";
  paketNama: string | null;
  hargaLisensi: number;
  tanggalMulaiLangganan: Date | null;
  tanggalBerakhirLangganan: Date | null;
  createdAt: Date | null;
  licenseValid: boolean;
  licenseReason?: string;
  daysRemaining?: number | null;
  jumlahSantri: number;
  jumlahGuru: number;
  jumlahAdmin: number;
  dbUrl: string | null;
  hasDbToken: boolean;
  dbTokenDecryptError: boolean;
  githubUrl: string | null;
  deploymentUrl: string | null;
  hasDeployHook: boolean;
  deployHookDecryptError: boolean;
  catatanInfra: string | null;
}

export interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  role: string | null;
  idCabang: string | null;
  namaLembaga: string | null;
  createdAt: Date;
}

export interface RiwayatLanggananItem {
  id: string;
  idCabang: string;
  namaLembaga: string | null;
  tipeLisensi: string;
  paketNama: string | null;
  nominal: number;
  periodeMulai: Date | null;
  periodeSelesai: Date | null;
  catatan: string | null;
  createdAt: Date;
}

export async function getSuperadminConsoleData(gateToken: string): Promise<{
  lembagaList: LembagaOverviewItem[];
  adminList: AdminUserItem[];
  riwayatList: RiwayatLanggananItem[];
  stats: {
    totalLembaga: number;
    totalRq: number;
    totalMdt: number;
    aktifCount: number;
    expiredCount: number;
    lifetimeCount: number;
    subscriptionCount: number;
    totalOmzet: number;
    totalSantri: number;
  };
  githubEnv: {
    hasEnvToken: boolean;
    defaultMasterRepo: string;
    canUseLocalSource: boolean;
  };
}> {
  await assertSuperadminGate(gateToken);

  const [cabangs, santriCounts, guruCounts, adminUsers, riwayatRows, omzetRows] = await Promise.all([
    db.select().from(cabang).orderBy(desc(cabang.createdAt), cabang.namaCabang),
    db
      .select({
        idCabang: santri.idCabang,
        cnt: sql<number>`count(*)`,
      })
      .from(santri)
      .groupBy(santri.idCabang),
    db
      .select({
        idCabang: guru.idCabang,
        cnt: sql<number>`count(*)`,
      })
      .from(guru)
      .groupBy(guru.idCabang),
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        idCabang: user.idCabang,
        createdAt: user.createdAt,
      })
      .from(user)
      .where(ne(user.role, "superadmin"))
      .orderBy(desc(user.createdAt)),
    db
      .select({
        id: riwayatLangganan.id,
        idCabang: riwayatLangganan.idCabang,
        namaLembaga: cabang.namaCabang,
        tipeLisensi: riwayatLangganan.tipeLisensi,
        paketNama: riwayatLangganan.paketNama,
        nominal: riwayatLangganan.nominal,
        periodeMulai: riwayatLangganan.periodeMulai,
        periodeSelesai: riwayatLangganan.periodeSelesai,
        catatan: riwayatLangganan.catatan,
        createdAt: riwayatLangganan.createdAt,
      })
      .from(riwayatLangganan)
      .leftJoin(cabang, eq(riwayatLangganan.idCabang, cabang.id))
      .orderBy(desc(riwayatLangganan.createdAt))
      .limit(100),
    db
      .select({
        total: sql<number>`COALESCE(SUM(${riwayatLangganan.nominal}), 0)`,
      })
      .from(riwayatLangganan),
  ]);

  const santriMap = new Map<string, number>();
  for (const row of santriCounts) {
    if (row.idCabang) santriMap.set(row.idCabang, Number(row.cnt) || 0);
  }
  const guruMap = new Map<string, number>();
  for (const row of guruCounts) {
    if (row.idCabang) guruMap.set(row.idCabang, Number(row.cnt) || 0);
  }
  const adminMap = new Map<string, number>();
  const cabangNameMap = new Map<string, string>();
  for (const c of cabangs) {
    cabangNameMap.set(c.id, c.namaCabang);
  }
  for (const u of adminUsers) {
    if (u.idCabang) adminMap.set(u.idCabang, (adminMap.get(u.idCabang) || 0) + 1);
  }

  const now = new Date();
  let expiredCount = 0;
  let aktifCount = 0;
  let totalSantri = 0;

  const lembagaList: LembagaOverviewItem[] = cabangs.map((c) => {
    const lic = evaluateTenantLicense(c, now);
    const jumlahSantri = santriMap.get(c.id) || 0;
    totalSantri += jumlahSantri;
    if (lic.valid) aktifCount++;
    if (c.isAktif && !lic.valid) expiredCount++;

    const dbTokenCheck = tryDecryptInfraSecret(c.dbTokenEncrypted);
    const hookCheck = tryDecryptInfraSecret(c.deployHookEncrypted);

    return {
      id: c.id,
      namaCabang: c.namaCabang,
      slug: c.slug || c.id,
      jenisLembaga: c.jenisLembaga || "RQ",
      alamat: c.alamat,
      isAktif: Boolean(c.isAktif),
      fiturTerkunci: parseLockedFeatures(c.fiturTerkunci),
      tipeLisensi: c.tipeLisensi === "subscription" ? "subscription" : "lifetime",
      paketNama: c.paketNama,
      hargaLisensi: c.hargaLisensi || 0,
      tanggalMulaiLangganan: c.tanggalMulaiLangganan,
      tanggalBerakhirLangganan: c.tanggalBerakhirLangganan,
      createdAt: c.createdAt,
      licenseValid: lic.valid,
      licenseReason: lic.reason,
      daysRemaining: lic.daysRemaining,
      jumlahSantri,
      jumlahGuru: guruMap.get(c.id) || 0,
      jumlahAdmin: adminMap.get(c.id) || 0,
      dbUrl: c.dbUrl || null,
      hasDbToken: Boolean(c.dbTokenEncrypted),
      dbTokenDecryptError: dbTokenCheck.failed,
      githubUrl: c.githubUrl || null,
      deploymentUrl: c.deploymentUrl || null,
      hasDeployHook: Boolean(c.deployHookEncrypted),
      deployHookDecryptError: hookCheck.failed,
      catatanInfra: c.catatanInfra || null,
    };
  });

  const adminList: AdminUserItem[] = adminUsers.map((u) => ({
    ...u,
    namaLembaga: u.idCabang ? cabangNameMap.get(u.idCabang) || "Lembaga Dihapus" : null,
  }));

  const totalOmzet = Number(omzetRows[0]?.total ?? 0);

  return {
    lembagaList,
    adminList,
    riwayatList: riwayatRows,
    stats: {
      totalLembaga: lembagaList.length,
      totalRq: lembagaList.filter((l) => l.jenisLembaga === "RQ").length,
      totalMdt: lembagaList.filter((l) => l.jenisLembaga === "MDT").length,
      aktifCount,
      expiredCount,
      lifetimeCount: lembagaList.filter((l) => l.tipeLisensi === "lifetime").length,
      subscriptionCount: lembagaList.filter((l) => l.tipeLisensi === "subscription").length,
      totalOmzet,
      totalSantri,
    },
    githubEnv: {
      hasEnvToken: Boolean(process.env.GITHUB_TOKEN?.trim()),
      defaultMasterRepo: process.env.GITHUB_MASTER_REPO?.trim() || "",
      canUseLocalSource:
        process.env.VERCEL !== "1" &&
        fs.existsSync(path.join(process.cwd(), "package.json")),
    },
  };
}

const createLembagaSchema = z.object({
  namaCabang: z.string().trim().min(2, "Nama lembaga wajib diisi").max(120),
  slug: z.string().trim().max(60).optional(),
  jenisLembaga: z.enum(["RQ", "MDT"]),
  alamat: z.string().trim().max(250).optional(),
  tipeLisensi: z.enum(["lifetime", "subscription"]),
  paketNama: z.string().trim().max(80).optional(),
  hargaLisensi: z.number().int().min(0),
  durasiBulan: z.number().int().min(1).max(60).optional(),
  tanggalMulaiCustom: z.string().trim().optional().nullable(),
  tanggalBerakhirCustom: z.string().trim().optional().nullable(),
  fiturTerkunci: z.array(z.string()).default([]),
  adminName: z.string().trim().max(100).optional(),
  adminUsername: z.string().trim().max(100).optional(),
  adminPassword: z.string().max(100).optional(),
});

function sanitizeFeatureList(raw: string[]): FeatureKey[] {
  const valid = new Set<string>(ALL_FEATURE_KEYS);
  return raw.filter((item): item is FeatureKey => valid.has(item));
}

function addMonths(base: Date, months: number): Date {
  const d = new Date(base.getTime());
  const originalDay = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDayOfTargetMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(originalDay, lastDayOfTargetMonth));
  return d;
}

function formatWibDateOnly(d: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

function resolveSubscriptionPeriod(opts: {
  tipeLisensi: "lifetime" | "subscription";
  durasiBulan?: number;
  tanggalMulaiCustom?: string | null;
  tanggalBerakhirCustom?: string | null;
  existingEnd?: Date | null;
  now: Date;
}):
  | { ok: true; periodeMulai: Date; periodeSelesai: Date | null; noteLabel: string }
  | { ok: false; error: string } {
  if (opts.tipeLisensi === "lifetime") {
    return {
      ok: true,
      periodeMulai: opts.now,
      periodeSelesai: null,
      noteLabel: "Aktivasi Jual Putus (Lifetime)",
    };
  }

  const startRaw = opts.tanggalMulaiCustom?.trim();
  const endRaw = opts.tanggalBerakhirCustom?.trim();

  if (startRaw || endRaw) {
    if (!endRaw) {
      return { ok: false, error: "Tanggal berakhir langganan wajib diisi." };
    }
    const cleanEnd = endRaw.slice(0, 10);
    const cleanStart = startRaw ? startRaw.slice(0, 10) : null;
    const periodeSelesai = new Date(`${cleanEnd}T23:59:59.000+07:00`);
    const periodeMulai = cleanStart
      ? new Date(`${cleanStart}T00:00:00.000+07:00`)
      : opts.now;

    if (Number.isNaN(periodeMulai.getTime()) || Number.isNaN(periodeSelesai.getTime())) {
      return { ok: false, error: "Format tanggal langganan tidak valid." };
    }
    if (periodeMulai.getTime() > periodeSelesai.getTime()) {
      return {
        ok: false,
        error: "Tanggal mulai langganan tidak boleh lebih besar dari tanggal berakhir.",
      };
    }

    return {
      ok: true,
      periodeMulai,
      periodeSelesai,
      noteLabel: `Periode ${formatWibDateOnly(periodeMulai)} s/d ${formatWibDateOnly(periodeSelesai)}`,
    };
  }

  const months = Math.max(1, opts.durasiBulan || 1);
  const baseDate =
    opts.existingEnd && opts.existingEnd > opts.now ? opts.existingEnd : opts.now;
  const periodeSelesai = addMonths(baseDate, months);
  return {
    ok: true,
    periodeMulai: baseDate,
    periodeSelesai,
    noteLabel: `${months} Bulan (${formatWibDateOnly(baseDate)} s/d ${formatWibDateOnly(periodeSelesai)})`,
  };
}

export async function createLembaga(
  gateToken: string,
  rawInput: z.input<typeof createLembagaSchema>
): Promise<{ success: boolean; error?: string; id?: string }> {
  try {
    await assertSuperadminGate(gateToken);
    const parsed = createLembagaSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues.map((i) => i.message).join(", ") };
    }

    const input = parsed.data;
    const baseSlug = slugifyLembagaName(input.slug || input.namaCabang);

    const [existingSlug] = await db
      .select({ id: cabang.id })
      .from(cabang)
      .where(eq(cabang.slug, baseSlug))
      .limit(1);
    if (existingSlug) {
      return { success: false, error: `Slug "${baseSlug}" sudah dipakai lembaga lain.` };
    }

    let adminEmail: string | null = null;
    let hashedAdminPassword: string | null = null;
    if (input.adminUsername && input.adminUsername.trim()) {
      const rawUser = input.adminUsername.trim().toLowerCase().replace(/\s+/g, "");
      adminEmail = rawUser.includes("@") ? rawUser : `${rawUser}@rumahquran.com`;
      if (!input.adminPassword || input.adminPassword.length < 6) {
        return { success: false, error: "Password admin minimal 6 karakter." };
      }
      const [existingEmail] = await db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, adminEmail))
        .limit(1);
      if (existingEmail) {
        return { success: false, error: `Email/Username "${adminEmail}" sudah terdaftar.` };
      }
      hashedAdminPassword = await hashPassword(input.adminPassword);
    }

    const now = new Date();
    const idCabang = uuidv4();
    const locked = sanitizeFeatureList(input.fiturTerkunci);
    const durasi = input.durasiBulan ?? 1;
    const period = resolveSubscriptionPeriod({
      tipeLisensi: input.tipeLisensi,
      durasiBulan: durasi,
      tanggalMulaiCustom: input.tanggalMulaiCustom,
      tanggalBerakhirCustom: input.tanggalBerakhirCustom,
      now,
    });
    if (!period.ok) {
      return { success: false, error: period.error };
    }

    await db.transaction(async (tx) => {
      await tx.insert(cabang).values({
        id: idCabang,
        namaCabang: input.namaCabang,
        slug: baseSlug,
        jenisLembaga: input.jenisLembaga,
        alamat: input.alamat || null,
        isAktif: true,
        fiturTerkunci: JSON.stringify(locked),
        tipeLisensi: input.tipeLisensi,
        paketNama: input.paketNama || (input.tipeLisensi === "lifetime" ? "Jual Putus" : `Bulanan (${durasi} Bln)`),
        hargaLisensi: input.hargaLisensi,
        tanggalMulaiLangganan: period.periodeMulai,
        tanggalBerakhirLangganan: period.periodeSelesai,
        createdAt: now,
      });

      await tx.insert(pengaturanProfil).values({
        id: uuidv4(),
        idCabang,
        namaRumahQuran: input.namaCabang,
        isPsbAktif: true,
        isCountdownAktif: false,
      });

      const days: Array<{ key: string; label: string; aktif: boolean }> = [
        { key: "senin", label: "Senin", aktif: true },
        { key: "selasa", label: "Selasa", aktif: true },
        { key: "rabu", label: "Rabu", aktif: true },
        { key: "kamis", label: "Kamis", aktif: true },
        { key: "jumat", label: "Jumat", aktif: true },
        { key: "sabtu", label: "Sabtu", aktif: true },
        { key: "minggu", label: "Minggu", aktif: false },
      ];
      await tx.insert(pengaturanHariAktif).values(
        days.map((d) => ({
          id: `${idCabang}_${d.key}`,
          idCabang,
          hari: d.label,
          isAktif: d.aktif,
        }))
      );

      await tx.insert(pengaturanAbsensiGlobal).values({
        id: uuidv4(),
        idCabang,
        isAutoAlpaAktif: false,
        isAudioMasukAktif: true,
        isAudioPulangAktif: true,
        isAudioGagalAktif: true,
        isSleepAktif: false,
        sleepTermasukGuru: true,
      });

      await tx.insert(riwayatLangganan).values({
        id: uuidv4(),
        idCabang,
        tipeLisensi: input.tipeLisensi,
        paketNama: input.paketNama || (input.tipeLisensi === "lifetime" ? "Jual Putus" : `Langganan ${durasi} Bulan`),
        nominal: input.hargaLisensi,
        periodeMulai: period.periodeMulai,
        periodeSelesai: period.periodeSelesai,
        catatan: `Pendaftaran awal lembaga (${period.noteLabel})`,
        createdAt: now,
      });

      if (adminEmail && hashedAdminPassword) {
        const userId = uuidv4();
        await tx.insert(user).values({
          id: userId,
          name: input.adminName?.trim() || `Admin ${input.namaCabang}`,
          email: adminEmail,
          emailVerified: true,
          role: "admin_cabang",
          idCabang,
          createdAt: now,
          updatedAt: now,
        });
        await tx.insert(account).values({
          id: uuidv4(),
          accountId: userId,
          providerId: "credential",
          userId,
          password: hashedAdminPassword,
          createdAt: now,
          updatedAt: now,
        });
      }
    });

    revalidatePath(`/akses-khusus/${gateToken}`);
    return { success: true, id: idCabang };
  } catch (error: unknown) {
    console.error("[createLembaga] Error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal mendaftarkan lembaga.",
    };
  }
}

export async function updateLembagaInfo(
  gateToken: string,
  idCabang: string,
  data: {
    namaCabang: string;
    slug: string;
    jenisLembaga: "RQ" | "MDT";
    alamat?: string | null;
    isAktif: boolean;
  }
): Promise<{ success: boolean; remoteSynced?: boolean; remoteWarning?: string; error?: string }> {
  try {
    await assertSuperadminGate(gateToken);
    const cleanName = data.namaCabang.trim();
    const cleanSlug = slugifyLembagaName(data.slug || cleanName);
    if (!cleanName) return { success: false, error: "Nama lembaga wajib diisi." };

    const [existing] = await db
      .select({
        id: cabang.id,
        slug: cabang.slug,
        dbUrl: cabang.dbUrl,
        dbTokenEncrypted: cabang.dbTokenEncrypted,
      })
      .from(cabang)
      .where(eq(cabang.id, idCabang))
      .limit(1);
    if (!existing) {
      return { success: false, error: "Lembaga tidak ditemukan." };
    }

    const [dup] = await db
      .select({ id: cabang.id })
      .from(cabang)
      .where(and(eq(cabang.slug, cleanSlug), ne(cabang.id, idCabang)))
      .limit(1);
    if (dup) {
      return { success: false, error: `Slug "${cleanSlug}" sudah digunakan lembaga lain.` };
    }

    await db
      .update(cabang)
      .set({
        namaCabang: cleanName,
        slug: cleanSlug,
        jenisLembaga: data.jenisLembaga,
        alamat: data.alamat?.trim() || null,
        isAktif: data.isAktif,
      })
      .where(eq(cabang.id, idCabang));

    const { remoteSynced, remoteWarning } = await syncRemoteTurso(existing, async (remoteClient) => {
      await remoteClient.execute({
        sql: "UPDATE cabang SET nama_cabang = ?, slug = ?, jenis_lembaga = ?, alamat = ?, is_aktif = ? WHERE id = ? OR slug = ?",
        args: [
          cleanName,
          cleanSlug,
          data.jenisLembaga,
          data.alamat?.trim() || null,
          data.isAktif ? 1 : 0,
          existing.id,
          existing.slug || existing.id,
        ],
      });
      await remoteClient.execute({
        sql: "UPDATE pengaturan_profil SET nama_rumah_quran = ? WHERE id_cabang = ?",
        args: [cleanName, existing.id],
      });
    });

    revalidatePath(`/akses-khusus/${gateToken}`);
    revalidatePath("/dashboard");
    if (existing.slug) {
      revalidatePath(`/l/${existing.slug}`, "layout");
    }
    if (cleanSlug !== existing.slug) {
      revalidatePath(`/l/${cleanSlug}`, "layout");
    }
    return { success: true, remoteSynced, remoteWarning };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal memperbarui lembaga.",
    };
  }
}

export async function updateLembagaInfra(
  gateToken: string,
  idCabang: string,
  payload: {
    dbUrl?: string | null;
    dbToken?: string | null;
    clearDbToken?: boolean;
    githubUrl?: string | null;
    deploymentUrl?: string | null;
    deployHookUrl?: string | null;
    clearDeployHook?: boolean;
    catatanInfra?: string | null;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    await assertSuperadminGate(gateToken);

    const [existing] = await db
      .select({
        id: cabang.id,
        dbTokenEncrypted: cabang.dbTokenEncrypted,
        deployHookEncrypted: cabang.deployHookEncrypted,
      })
      .from(cabang)
      .where(eq(cabang.id, idCabang))
      .limit(1);
    if (!existing) {
      return { success: false, error: "Lembaga tidak ditemukan." };
    }

    const dbCheck = validateRemoteDbUrl(payload.dbUrl);
    if (!dbCheck.ok) return { success: false, error: dbCheck.error };

    const githubCheck = validateWebUrl(payload.githubUrl, "Link GitHub");
    if (!githubCheck.ok) return { success: false, error: githubCheck.error };

    const deployCheck = validateWebUrl(payload.deploymentUrl, "Link Deployment / Web");
    if (!deployCheck.ok) return { success: false, error: deployCheck.error };

    const cleanHookInput = (payload.deployHookUrl || "").trim();
    const hookCheck = validateVercelDeployHookUrl(cleanHookInput);
    if (!hookCheck.ok) return { success: false, error: hookCheck.error };

    const cleanToken = (payload.dbToken || "").trim();
    const encryptedToken = payload.clearDbToken
      ? null
      : cleanToken
        ? encryptInfraSecret(cleanToken)
        : existing.dbTokenEncrypted;

    const encryptedHook = payload.clearDeployHook
      ? null
      : hookCheck.value
        ? encryptInfraSecret(hookCheck.value)
        : existing.deployHookEncrypted;

    const cleanCatatan = (payload.catatanInfra || "").trim().slice(0, 4000) || null;

    await db
      .update(cabang)
      .set({
        dbUrl: dbCheck.value,
        dbTokenEncrypted: encryptedToken,
        githubUrl: githubCheck.value,
        deploymentUrl: deployCheck.value,
        deployHookEncrypted: encryptedHook,
        catatanInfra: cleanCatatan,
      })
      .where(eq(cabang.id, idCabang));

    revalidatePath(`/akses-khusus/${gateToken}`);
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal menyimpan pengaturan infrastruktur.",
    };
  }
}

export async function pushLembagaSchemaAndSeed(
  gateToken: string,
  idCabang: string,
  overrideDbUrl?: string | null,
  overrideDbToken?: string | null
): Promise<PushTursoResult> {
  try {
    await assertSuperadminGate(gateToken);

    const [tenant] = await db
      .select()
      .from(cabang)
      .where(eq(cabang.id, idCabang))
      .limit(1);
    if (!tenant) {
      return { success: false, error: "Lembaga tidak ditemukan." };
    }

    const targetDbUrl = (overrideDbUrl ?? tenant.dbUrl ?? "").trim();
    const cleanOverrideToken = (overrideDbToken ?? "").trim();
    const targetDbToken = cleanOverrideToken
      ? cleanOverrideToken
      : decryptInfraSecret(tenant.dbTokenEncrypted) || null;

    const [[profilRow], adminUsers] = await Promise.all([
      db
        .select()
        .from(pengaturanProfil)
        .where(eq(pengaturanProfil.idCabang, idCabang))
        .limit(1),
      db
        .select()
        .from(user)
        .where(and(eq(user.idCabang, idCabang), ne(user.role, "superadmin"))),
    ]);

    const adminsWithAccounts = await Promise.all(
      adminUsers.map(async (u) => {
        const [acc] = await db
          .select()
          .from(account)
          .where(and(eq(account.userId, u.id), eq(account.providerId, "credential")))
          .limit(1);
        return {
          user: {
            id: u.id,
            name: u.name,
            email: u.email,
            emailVerified: Boolean(u.emailVerified),
            image: u.image ?? null,
            role: u.role ?? "admin_cabang",
            idCabang: u.idCabang ?? idCabang,
            createdAt: u.createdAt,
            updatedAt: u.updatedAt,
          },
          account: acc
            ? {
                id: acc.id,
                accountId: acc.accountId,
                providerId: acc.providerId,
                userId: acc.userId,
                password: acc.password ?? null,
                createdAt: acc.createdAt,
                updatedAt: acc.updatedAt,
              }
            : null,
        };
      })
    );

    return await pushSchemaAndSeedToRemoteTurso(targetDbUrl, targetDbToken, {
      cabang: {
        id: tenant.id,
        namaCabang: tenant.namaCabang,
        slug: tenant.slug,
        jenisLembaga: tenant.jenisLembaga || "RQ",
        alamat: tenant.alamat,
        isAktif: Boolean(tenant.isAktif),
        fiturTerkunci: tenant.fiturTerkunci || "[]",
        tipeLisensi: tenant.tipeLisensi || "lifetime",
        paketNama: tenant.paketNama,
        hargaLisensi: tenant.hargaLisensi || 0,
        tanggalMulaiLangganan: tenant.tanggalMulaiLangganan,
        tanggalBerakhirLangganan: tenant.tanggalBerakhirLangganan,
        qrisStaticPayload: tenant.qrisStaticPayload,
        namaBank: tenant.namaBank,
        nomorRekening: tenant.nomorRekening,
        atasNamaRekening: tenant.atasNamaRekening,
        createdAt: tenant.createdAt,
      },
      profil: profilRow
        ? {
            namaRumahQuran: profilRow.namaRumahQuran,
            urlLogo: profilRow.urlLogo,
            warnaTema: profilRow.warnaTema,
            passwordAbsensi: profilRow.passwordAbsensi,
            isPsbAktif: profilRow.isPsbAktif,
            isCountdownAktif: profilRow.isCountdownAktif,
            batasWaktuPsb: profilRow.batasWaktuPsb,
          }
        : null,
      admins: adminsWithAccounts,
    });
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal melakukan push skema ke Turso.",
    };
  }
}

export async function triggerLembagaDeployHook(
  gateToken: string,
  hookUrl: string,
  idCabang?: string
): Promise<DeployHookResult> {
  try {
    await assertSuperadminGate(gateToken);
    let targetHookUrl = (hookUrl || "").trim();
    if (!targetHookUrl && idCabang) {
      const [tenant] = await db
        .select({ deployHookEncrypted: cabang.deployHookEncrypted })
        .from(cabang)
        .where(eq(cabang.id, idCabang))
        .limit(1);
      if (tenant?.deployHookEncrypted) {
        const dec = tryDecryptInfraSecret(tenant.deployHookEncrypted);
        if (dec.failed) {
          return {
            success: false,
            error: "Deploy Hook tersimpan gagal didekripsi (cek BETTER_AUTH_SECRET). Masukkan URL baru.",
          };
        }
        targetHookUrl = dec.value;
      }
    }
    return await triggerDeployHookWebhook(targetHookUrl);
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal memicu deploy hook.",
    };
  }
}

export async function createGithubRepoFromTemplateAction(
  gateToken: string,
  payload: {
    idCabang: string;
    templateRepoInput: string;
    targetRepoInput: string;
    isPrivate: boolean;
    tokenOverride?: string | null;
  }
): Promise<GitHubTemplateCreateResult> {
  try {
    await assertSuperadminGate(gateToken);
    const token =
      payload.tokenOverride?.trim() || process.env.GITHUB_TOKEN?.trim() || "";
    if (!token) {
      return {
        success: false,
        error: "GITHUB_TOKEN belum disetel di .env atau kolom Token GitHub.",
      };
    }

    const res = await createGithubRepoFromTemplate({
      token,
      templateRepoInput: payload.templateRepoInput,
      targetRepoInput: payload.targetRepoInput,
      isPrivate: payload.isPrivate,
    });

    if (res.success && res.htmlUrl) {
      await db
        .update(cabang)
        .set({ githubUrl: res.htmlUrl })
        .where(eq(cabang.id, payload.idCabang));
      revalidatePath(`/akses-khusus/${gateToken}`);
    }

    return res;
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal membuat repo GitHub dari template.",
    };
  }
}

export async function pushProjectToGithubAction(
  gateToken: string,
  payload: {
    idCabang: string;
    targetRepoInput: string;
    branch?: string;
    sourceMode: "local" | "github_master";
    masterRepoInput?: string;
    masterBranch?: string;
    tokenOverride?: string | null;
  }
): Promise<GitHubPushResult> {
  try {
    await assertSuperadminGate(gateToken);
    const token =
      payload.tokenOverride?.trim() || process.env.GITHUB_TOKEN?.trim() || "";
    if (!token) {
      return {
        success: false,
        error: "GITHUB_TOKEN belum disetel di .env atau kolom Token GitHub.",
      };
    }

    const res = await pushProjectToGithubRepo({
      token,
      targetRepoInput: payload.targetRepoInput,
      branch: payload.branch,
      sourceMode: payload.sourceMode,
      masterRepoInput: payload.masterRepoInput,
      masterBranch: payload.masterBranch,
    });

    if (res.success && res.htmlUrl) {
      await db
        .update(cabang)
        .set({ githubUrl: res.htmlUrl })
        .where(eq(cabang.id, payload.idCabang));
      revalidatePath(`/akses-khusus/${gateToken}`);
    }

    return res;
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal melakukan push kode ke GitHub.",
    };
  }
}

export async function testLembagaDbConnection(
  gateToken: string,
  dbUrl: string,
  dbToken?: string | null,
  idCabang?: string
): Promise<{
  success: boolean;
  latencyMs?: number;
  tableCount?: number;
  santriCount?: number | null;
  guruCount?: number | null;
  error?: string;
}> {
  try {
    await assertSuperadminGate(gateToken);

    const dbCheck = validateRemoteDbUrl(dbUrl);
    if (!dbCheck.ok || !dbCheck.value) {
      return {
        success: false,
        error: dbCheck.error || "Link Database wajib diisi sebelum menguji koneksi.",
      };
    }

    let resolvedToken = (dbToken || "").trim() || undefined;
    if (!resolvedToken && idCabang) {
      const [tenant] = await db
        .select({ dbTokenEncrypted: cabang.dbTokenEncrypted })
        .from(cabang)
        .where(eq(cabang.id, idCabang))
        .limit(1);
      if (tenant?.dbTokenEncrypted) {
        const dec = tryDecryptInfraSecret(tenant.dbTokenEncrypted);
        if (dec.failed) {
          return {
            success: false,
            error: "Token DB tersimpan gagal didekripsi (cek BETTER_AUTH_SECRET). Masukkan token baru.",
          };
        }
        resolvedToken = dec.value || undefined;
      }
    }

    const start = Date.now();
    const client = createClient({
      url: dbCheck.value,
      authToken: resolvedToken,
    });

    try {
      const tablesRes = await client.execute(
        "SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
      );
      const tableCount = Number(tablesRes.rows[0]?.cnt ?? 0);

      let santriCount: number | null = null;
      let guruCount: number | null = null;

      try {
        const sRes = await client.execute("SELECT COUNT(*) AS cnt FROM santri");
        santriCount = Number(sRes.rows[0]?.cnt ?? 0);
      } catch {
        santriCount = null;
      }

      try {
        const gRes = await client.execute("SELECT COUNT(*) AS cnt FROM guru");
        guruCount = Number(gRes.rows[0]?.cnt ?? 0);
      } catch {
        guruCount = null;
      }

      return {
        success: true,
        latencyMs: Date.now() - start,
        tableCount,
        santriCount,
        guruCount,
      };
    } finally {
      client.close();
    }
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Koneksi database gagal.",
    };
  }
}

export async function updateLembagaFitur(
  gateToken: string,
  idCabang: string,
  fiturTerkunci: string[],
  paketNama?: string | null
): Promise<{ success: boolean; remoteSynced?: boolean; remoteWarning?: string; error?: string }> {
  try {
    await assertSuperadminGate(gateToken);
    const cleanLocked = sanitizeFeatureList(fiturTerkunci);
    const lockedJson = JSON.stringify(cleanLocked);

    const [existing] = await db
      .select({
        id: cabang.id,
        slug: cabang.slug,
        dbUrl: cabang.dbUrl,
        dbTokenEncrypted: cabang.dbTokenEncrypted,
      })
      .from(cabang)
      .where(eq(cabang.id, idCabang))
      .limit(1);

    await db
      .update(cabang)
      .set({
        fiturTerkunci: lockedJson,
        ...(paketNama !== undefined ? { paketNama: paketNama || null } : {}),
      })
      .where(eq(cabang.id, idCabang));

    const { remoteSynced, remoteWarning } = await syncRemoteTurso(existing, async (remoteClient) => {
      if (paketNama !== undefined) {
        await remoteClient.execute({
          sql: "UPDATE cabang SET fitur_terkunci = ?, paket_nama = ? WHERE id = ? OR slug = ?",
          args: [lockedJson, paketNama || null, existing?.id || idCabang, existing?.slug || idCabang],
        });
      } else {
        await remoteClient.execute({
          sql: "UPDATE cabang SET fitur_terkunci = ? WHERE id = ? OR slug = ?",
          args: [lockedJson, existing?.id || idCabang, existing?.slug || idCabang],
        });
      }
    });

    revalidatePath(`/akses-khusus/${gateToken}`);
    revalidatePath("/dashboard");
    if (existing?.slug) {
      revalidatePath(`/l/${existing.slug}`, "layout");
    }
    return { success: true, remoteSynced, remoteWarning };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal memperbarui kunci fitur.",
    };
  }
}

export async function updateLembagaLisensi(
  gateToken: string,
  payload: {
    idCabang: string;
    tipeLisensi: "lifetime" | "subscription";
    paketNama?: string;
    nominal: number;
    tambahBulan?: number;
    tanggalMulaiCustom?: string | null;
    tanggalBerakhirCustom?: string | null;
    catatan?: string;
    aktifkanLembaga?: boolean;
  }
): Promise<{ success: boolean; remoteSynced?: boolean; remoteWarning?: string; error?: string }> {
  try {
    await assertSuperadminGate(gateToken);
    const [existing] = await db
      .select()
      .from(cabang)
      .where(eq(cabang.id, payload.idCabang))
      .limit(1);
    if (!existing) {
      return { success: false, error: "Lembaga tidak ditemukan." };
    }

    const now = new Date();
    const period = resolveSubscriptionPeriod({
      tipeLisensi: payload.tipeLisensi,
      durasiBulan: payload.tambahBulan,
      tanggalMulaiCustom: payload.tanggalMulaiCustom,
      tanggalBerakhirCustom: payload.tanggalBerakhirCustom,
      existingEnd: existing.tanggalBerakhirLangganan
        ? new Date(existing.tanggalBerakhirLangganan)
        : null,
      now,
    });
    if (!period.ok) {
      return { success: false, error: period.error };
    }

    const nextIsAktif =
      payload.aktifkanLembaga !== undefined ? payload.aktifkanLembaga : Boolean(existing.isAktif);
    const nextPaketNama =
      payload.paketNama?.trim() ||
      (payload.tipeLisensi === "lifetime" ? "Jual Putus" : "Berlangganan Bulanan");
    const nextHarga = Math.max(0, Math.floor(payload.nominal));
    const nextStart = payload.tanggalMulaiCustom
      ? period.periodeMulai
      : existing.tanggalMulaiLangganan || period.periodeMulai;

    await db.transaction(async (tx) => {
      await tx
        .update(cabang)
        .set({
          isAktif: nextIsAktif,
          tipeLisensi: payload.tipeLisensi,
          paketNama: nextPaketNama,
          hargaLisensi: nextHarga,
          tanggalMulaiLangganan: nextStart,
          tanggalBerakhirLangganan: period.periodeSelesai,
        })
        .where(eq(cabang.id, payload.idCabang));

      await tx.insert(riwayatLangganan).values({
        id: uuidv4(),
        idCabang: payload.idCabang,
        tipeLisensi: payload.tipeLisensi,
        paketNama:
          payload.paketNama?.trim() ||
          (payload.tipeLisensi === "lifetime" ? "Jual Putus" : "Perpanjangan Langganan"),
        nominal: nextHarga,
        periodeMulai: period.periodeMulai,
        periodeSelesai: period.periodeSelesai,
        catatan: payload.catatan?.trim() || period.noteLabel,
        createdAt: now,
      });
    });

    const { remoteSynced, remoteWarning } = await syncRemoteTurso(existing, async (remoteClient) => {
      await remoteClient.execute({
        sql: `UPDATE cabang SET
          is_aktif = ?,
          tipe_lisensi = ?,
          paket_nama = ?,
          harga_lisensi = ?,
          tanggal_mulai_langganan = ?,
          tanggal_berakhir_langganan = ?
        WHERE id = ? OR slug = ?`,
        args: [
          nextIsAktif ? 1 : 0,
          payload.tipeLisensi,
          nextPaketNama,
          nextHarga,
          Math.floor(new Date(nextStart).getTime() / 1000),
          period.periodeSelesai ? Math.floor(period.periodeSelesai.getTime() / 1000) : null,
          existing.id,
          existing.slug || existing.id,
        ],
      });
    });

    revalidatePath(`/akses-khusus/${gateToken}`);
    revalidatePath("/dashboard");
    if (existing.slug) {
      revalidatePath(`/l/${existing.slug}`, "layout");
    }
    return { success: true, remoteSynced, remoteWarning };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal memperbarui lisensi.",
    };
  }
}

export async function createLembagaAdmin(
  gateToken: string,
  payload: {
    idCabang: string;
    name: string;
    usernameOrEmail: string;
    password: string;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    await assertSuperadminGate(gateToken);
    if (!payload.idCabang) return { success: false, error: "Lembaga wajib dipilih." };
    if (!payload.name.trim()) return { success: false, error: "Nama admin wajib diisi." };
    if (payload.password.length < 6) {
      return { success: false, error: "Password minimal 6 karakter." };
    }

    const raw = payload.usernameOrEmail.trim().toLowerCase().replace(/\s+/g, "");
    if (!raw) return { success: false, error: "Username/email wajib diisi." };
    const email = raw.includes("@") ? raw : `${raw}@rumahquran.com`;

    const [existing] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email))
      .limit(1);
    if (existing) {
      return { success: false, error: `Email/Username "${email}" sudah terdaftar.` };
    }

    const hashed = await hashPassword(payload.password);
    const now = new Date();
    const userId = uuidv4();

    await db.transaction(async (tx) => {
      await tx.insert(user).values({
        id: userId,
        name: payload.name.trim(),
        email,
        emailVerified: true,
        role: "admin_cabang",
        idCabang: payload.idCabang,
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(account).values({
        id: uuidv4(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: hashed,
        createdAt: now,
        updatedAt: now,
      });
    });

    revalidatePath(`/akses-khusus/${gateToken}`);
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal membuat akun admin.",
    };
  }
}

export async function resetLembagaAdminPassword(
  gateToken: string,
  userId: string,
  newPassword: string
): Promise<{ success: boolean; remoteSynced?: boolean; remoteWarning?: string; error?: string }> {
  try {
    await assertSuperadminGate(gateToken);
    if (newPassword.length < 6) {
      return { success: false, error: "Password baru minimal 6 karakter." };
    }

    const [target] = await db
      .select({ id: user.id, role: user.role, idCabang: user.idCabang })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (!target || target.role === "superadmin") {
      return { success: false, error: "Akun admin tidak ditemukan." };
    }

    const hashed = await hashPassword(newPassword);
    const now = new Date();
    const nowSec = Math.floor(now.getTime() / 1000);

    const updated = await db
      .update(account)
      .set({ password: hashed, updatedAt: now })
      .where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
      .returning({ id: account.id });

    if (updated.length === 0) {
      await db.insert(account).values({
        id: uuidv4(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: hashed,
        createdAt: now,
        updatedAt: now,
      });
    }

    await db.delete(sessionTable).where(eq(sessionTable.userId, userId));

    let remoteSynced = false;
    let remoteWarning: string | undefined;
    if (target.idCabang) {
      const [tenant] = await db
        .select({
          id: cabang.id,
          slug: cabang.slug,
          dbUrl: cabang.dbUrl,
          dbTokenEncrypted: cabang.dbTokenEncrypted,
        })
        .from(cabang)
        .where(eq(cabang.id, target.idCabang))
        .limit(1);
      const syncRes = await syncRemoteTurso(tenant, async (remoteClient) => {
        await remoteClient.execute({
          sql: "UPDATE account SET password = ?, updatedAt = ? WHERE userId = ? AND providerId = 'credential'",
          args: [hashed, nowSec, userId],
        });
        await remoteClient.execute({
          sql: "DELETE FROM session WHERE userId = ?",
          args: [userId],
        });
      });
      remoteSynced = syncRes.remoteSynced;
      remoteWarning = syncRes.remoteWarning;
    }

    return { success: true, remoteSynced, remoteWarning };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal mereset password.",
    };
  }
}

export async function deleteLembaga(
  gateToken: string,
  idCabang: string,
  confirmSlug: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await assertSuperadminGate(gateToken);
    const [existing] = await db
      .select({ id: cabang.id, slug: cabang.slug, namaCabang: cabang.namaCabang })
      .from(cabang)
      .where(eq(cabang.id, idCabang))
      .limit(1);
    if (!existing) {
      return { success: false, error: "Lembaga tidak ditemukan." };
    }
    const expectedSlug = existing.slug || existing.id;
    if (confirmSlug.trim() !== expectedSlug) {
      return {
        success: false,
        error: `Konfirmasi slug tidak cocok. Ketik persis "${expectedSlug}".`,
      };
    }

    const [santriCnt] = await db
      .select({ cnt: sql<number>`count(*)` })
      .from(santri)
      .where(eq(santri.idCabang, idCabang));
    const [guruCnt] = await db
      .select({ cnt: sql<number>`count(*)` })
      .from(guru)
      .where(eq(guru.idCabang, idCabang));
    if ((Number(santriCnt?.cnt) || 0) > 0 || (Number(guruCnt?.cnt) || 0) > 0) {
      return {
        success: false,
        error:
          "Lembaga masih memiliki data santri/guru. Nonaktifkan (suspend) saja agar riwayat tidak hilang.",
      };
    }

    await db.transaction(async (tx) => {
      const admins = await tx
        .select({ id: user.id })
        .from(user)
        .where(and(eq(user.idCabang, idCabang), ne(user.role, "superadmin")));

      for (const adm of admins) {
        await tx.delete(sessionTable).where(eq(sessionTable.userId, adm.id));
        await tx.delete(account).where(eq(account.userId, adm.id));
        await tx.delete(user).where(eq(user.id, adm.id));
      }

      await tx.delete(riwayatLangganan).where(eq(riwayatLangganan.idCabang, idCabang));
      await tx.delete(pengaturanHariAktif).where(eq(pengaturanHariAktif.idCabang, idCabang));
      await tx
        .delete(pengaturanAbsensiGlobal)
        .where(eq(pengaturanAbsensiGlobal.idCabang, idCabang));
      await tx.delete(pengaturanProfil).where(eq(pengaturanProfil.idCabang, idCabang));
      await tx.delete(cabang).where(eq(cabang.id, idCabang));
    });

    revalidatePath(`/akses-khusus/${gateToken}`);
    revalidatePath("/dashboard");
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal menghapus lembaga (mungkin masih ada data operasional terkait).",
    };
  }
}

export async function deleteLembagaAdmin(
  gateToken: string,
  userId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await assertSuperadminGate(gateToken);
    const [target] = await db
      .select({ id: user.id, role: user.role })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    if (!target || target.role === "superadmin") {
      return { success: false, error: "Akun tidak valid untuk dihapus." };
    }

    await db.transaction(async (tx) => {
      await tx.delete(sessionTable).where(eq(sessionTable.userId, userId));
      await tx.delete(account).where(eq(account.userId, userId));
      await tx.delete(user).where(eq(user.id, userId));
    });

    revalidatePath(`/akses-khusus/${gateToken}`);
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal menghapus akun admin (mungkin terikat log transaksi).",
    };
  }
}
