import { db } from "@/db";
import { absensi, hariLibur, pengaturanAbsensiGlobal, pengaturanHariAktif, santri } from "@/db/schema";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { getWibDateParts, getWibDayBounds, getWibDayOfWeek } from "@/lib/date";

const NAMA_HARI_BY_DAY_INDEX = ["minggu", "senin", "selasa", "rabu", "kamis", "jumat", "sabtu"] as const;
const NAMA_HARI_LABEL_BY_DAY_INDEX = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"] as const;

export interface HolidayRule {
  id: string;
  tanggal: string;
  tanggalSelesai: string | null;
  idHalaqoh: string | null;
  keterangan: string;
  isAktif: boolean | null;
}

export interface SleepConfig {
  isSleepAktif: boolean;
  sleepMulai: Date | null;
  sleepSelesai: Date | null;
  sleepKeterangan: string | null;
  sleepTermasukGuru: boolean;
}

export interface ActiveSleepInfo {
  keterangan: string;
  mulai: Date;
  selesai: Date;
  termasukGuru: boolean;
}

export interface HolidayContext {
  activeDays: Map<string, boolean>;
  rules: HolidayRule[];
  sleep: SleepConfig;
}

export async function loadHolidayContext(idCabang?: string | null): Promise<HolidayContext> {
  const [aktifRows, liburRows, globalRows] = await Promise.all([
    idCabang
      ? db.select().from(pengaturanHariAktif).where(eq(pengaturanHariAktif.idCabang, idCabang))
      : db.select().from(pengaturanHariAktif),
    db
      .select({
        id: hariLibur.id,
        tanggal: hariLibur.tanggal,
        tanggalSelesai: hariLibur.tanggalSelesai,
        idHalaqoh: hariLibur.idHalaqoh,
        keterangan: hariLibur.keterangan,
        isAktif: hariLibur.isAktif,
      })
      .from(hariLibur)
      .where(
        idCabang
          ? and(eq(hariLibur.isAktif, true), eq(hariLibur.idCabang, idCabang))
          : eq(hariLibur.isAktif, true)
      ),
    db
      .select({
        isSleepAktif: pengaturanAbsensiGlobal.isSleepAktif,
        sleepMulai: pengaturanAbsensiGlobal.sleepMulai,
        sleepSelesai: pengaturanAbsensiGlobal.sleepSelesai,
        sleepKeterangan: pengaturanAbsensiGlobal.sleepKeterangan,
        sleepTermasukGuru: pengaturanAbsensiGlobal.sleepTermasukGuru,
      })
      .from(pengaturanAbsensiGlobal)
      .where(idCabang ? eq(pengaturanAbsensiGlobal.idCabang, idCabang) : undefined)
      .limit(1),
  ]);

  const activeDays = new Map<string, boolean>();
  for (const row of aktifRows) {
    // Mendukung format id 'senin' maupun '<idCabang>_senin'
    activeDays.set(row.hari.toLowerCase(), row.isAktif ?? true);
  }

  const g = globalRows[0];
  const sleep: SleepConfig = {
    isSleepAktif: Boolean(g?.isSleepAktif),
    sleepMulai: g?.sleepMulai ? new Date(g.sleepMulai) : null,
    sleepSelesai: g?.sleepSelesai ? new Date(g.sleepSelesai) : null,
    sleepKeterangan: g?.sleepKeterangan ?? null,
    sleepTermasukGuru: g?.sleepTermasukGuru !== undefined ? Boolean(g.sleepTermasukGuru) : true,
  };

  return {
    activeDays,
    rules: liburRows,
    sleep,
  };
}

export function getActiveSleepAt(sleep: SleepConfig, at: Date = new Date()): ActiveSleepInfo | null {
  if (!sleep.isSleepAktif || !sleep.sleepMulai || !sleep.sleepSelesai) return null;
  const t = at.getTime();
  const startMs = sleep.sleepMulai.getTime();
  const endMs = sleep.sleepSelesai.getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs > endMs) return null;
  if (t >= startMs && t <= endMs) {
    return {
      keterangan: sleep.sleepKeterangan?.trim() || "Mode Libur / Sleep",
      mulai: sleep.sleepMulai,
      selesai: sleep.sleepSelesai,
      termasukGuru: sleep.sleepTermasukGuru,
    };
  }
  return null;
}

export function getSleepDateRangeWib(sleep: SleepConfig): { startDateStr: string; endDateStr: string } | null {
  if (!sleep.isSleepAktif || !sleep.sleepMulai || !sleep.sleepSelesai) return null;
  if (Number.isNaN(sleep.sleepMulai.getTime()) || Number.isNaN(sleep.sleepSelesai.getTime())) return null;
  const startDateStr = getWibDateParts(sleep.sleepMulai).isoDateString;
  const endDateStr = getWibDateParts(sleep.sleepSelesai).isoDateString;
  if (startDateStr > endDateStr) return null;
  return { startDateStr, endDateStr };
}

export function doesRuleMatchDate(rule: HolidayRule, dateStr: string): boolean {
  const start = rule.tanggal;
  const end = rule.tanggalSelesai && rule.tanggalSelesai >= start ? rule.tanggalSelesai : start;
  return dateStr >= start && dateStr <= end;
}

export function getActiveDayReason(ctx: HolidayContext, dateStr: string): string | null {
  const dayIdx = getWibDayOfWeek(dateStr);
  const key = NAMA_HARI_BY_DAY_INDEX[dayIdx];
  const label = NAMA_HARI_LABEL_BY_DAY_INDEX[dayIdx];
  const isAktif = ctx.activeDays.get(key);
  if (isAktif === false) {
    return `Hari Libur Rutin (${label})`;
  }
  return null;
}

/**
 * Mengecek alasan libur berbasis tanggal kalender WIB (YYYY-MM-DD).
 * Dipakai untuk Rekap Bulanan, Auto-Alpa, Kirim WA Alpa, Belum Hadir, Dashboard, dan Portal Ortu.
 */
export function getHolidayReasonForDate(
  ctx: HolidayContext,
  dateStr: string,
  options?: { idHalaqoh?: string | null; isGuru?: boolean }
): string | null {
  const isGuru = Boolean(options?.isGuru);
  const sleepRange = getSleepDateRangeWib(ctx.sleep);

  if (sleepRange && dateStr >= sleepRange.startDateStr && dateStr <= sleepRange.endDateStr) {
    if (!isGuru || ctx.sleep.sleepTermasukGuru) {
      return ctx.sleep.sleepKeterangan?.trim() || "Libur Semester (Sleep Mode)";
    }
  }

  const inactiveDayReason = getActiveDayReason(ctx, dateStr);
  if (inactiveDayReason) return inactiveDayReason;

  // Cek libur global (idHalaqoh null)
  for (const rule of ctx.rules) {
    if (!rule.idHalaqoh && doesRuleMatchDate(rule, dateStr)) {
      return rule.keterangan;
    }
  }

  // Libur parsial hanya berlaku untuk santri pada halaqah terkait
  if (!isGuru && options?.idHalaqoh) {
    for (const rule of ctx.rules) {
      if (rule.idHalaqoh === options.idHalaqoh && doesRuleMatchDate(rule, dateStr)) {
        return rule.keterangan;
      }
    }
  }

  return null;
}

/**
 * Mengecek alasan libur secara presisi pada waktu tertentu (sampai jam & menit WIB untuk Mode Sleep).
 * Dipakai oleh mesin kiosk (QR, wajah, manual) dan cron real-time (auto-belum-hadir, reminder-absen, auto-hadir-guru).
 */
export function getHolidayReasonAtInstant(
  ctx: HolidayContext,
  at: Date = new Date(),
  options?: { idHalaqoh?: string | null; isGuru?: boolean }
): string | null {
  const isGuru = Boolean(options?.isGuru);
  const activeSleep = getActiveSleepAt(ctx.sleep, at);
  if (activeSleep && (!isGuru || activeSleep.termasukGuru)) {
    return activeSleep.keterangan;
  }

  const dateStr = getWibDateParts(at).isoDateString;
  const inactiveDayReason = getActiveDayReason(ctx, dateStr);
  if (inactiveDayReason) return inactiveDayReason;

  for (const rule of ctx.rules) {
    if (!rule.idHalaqoh && doesRuleMatchDate(rule, dateStr)) {
      return rule.keterangan;
    }
  }

  if (!isGuru && options?.idHalaqoh) {
    for (const rule of ctx.rules) {
      if (rule.idHalaqoh === options.idHalaqoh && doesRuleMatchDate(rule, dateStr)) {
        return rule.keterangan;
      }
    }
  }

  return null;
}

export async function getActiveSleepBannerInfo(
  at: Date = new Date(),
  idCabang?: string | null
): Promise<ActiveSleepInfo | null> {
  const [g] = await db
    .select({
      isSleepAktif: pengaturanAbsensiGlobal.isSleepAktif,
      sleepMulai: pengaturanAbsensiGlobal.sleepMulai,
      sleepSelesai: pengaturanAbsensiGlobal.sleepSelesai,
      sleepKeterangan: pengaturanAbsensiGlobal.sleepKeterangan,
      sleepTermasukGuru: pengaturanAbsensiGlobal.sleepTermasukGuru,
    })
    .from(pengaturanAbsensiGlobal)
    .where(idCabang ? eq(pengaturanAbsensiGlobal.idCabang, idCabang) : undefined)
    .limit(1);

  if (!g) return null;
  return getActiveSleepAt(
    {
      isSleepAktif: Boolean(g.isSleepAktif),
      sleepMulai: g.sleepMulai ? new Date(g.sleepMulai) : null,
      sleepSelesai: g.sleepSelesai ? new Date(g.sleepSelesai) : null,
      sleepKeterangan: g.sleepKeterangan ?? null,
      sleepTermasukGuru: Boolean(g.sleepTermasukGuru),
    },
    at
  );
}

/**
 * Mengarsipkan (soft-archive, bukan hapus permanen) catatan alpa otomatis (metodeScan='sistem')
 * pada rentang tanggal WIB tertentu, opsional khusus 1 halaqah.
 */
export async function archiveAutoAlpaInRange(
  startDateStr: string,
  endDateStr: string,
  idHalaqoh?: string | null,
  idCabang?: string | null
): Promise<number> {
  if (!startDateStr || !endDateStr || startDateStr > endDateStr) return 0;

  const { start } = getWibDayBounds(startDateStr);
  const { end } = getWibDayBounds(endDateStr);

  const conditions = [
    eq(absensi.statusKehadiran, "alpa"),
    eq(absensi.metodeScan, "sistem"),
    eq(absensi.isArchived, 0),
    gte(absensi.waktuScan, start),
    lte(absensi.waktuScan, end),
  ];

  if (idCabang || idHalaqoh) {
    const santriConds = [];
    if (idCabang) santriConds.push(eq(santri.idCabang, idCabang));
    if (idHalaqoh) santriConds.push(eq(santri.idHalaqoh, idHalaqoh));
    const santriRows = await db
      .select({ id: santri.id })
      .from(santri)
      .where(santriConds.length === 1 ? santriConds[0] : and(...santriConds));
    const santriIds = santriRows.map((s) => s.id);
    if (santriIds.length === 0) return 0;
    conditions.push(inArray(absensi.idSantri, santriIds));
  }

  const targetRows = await db
    .select({ id: absensi.id })
    .from(absensi)
    .where(and(...conditions));

  if (targetRows.length === 0) return 0;

  const ids = targetRows.map((r) => r.id);
  const chunkSize = 200;
  for (let i = 0; i < ids.length; i += chunkSize) {
    await db
      .update(absensi)
      .set({ isArchived: 1 })
      .where(inArray(absensi.id, ids.slice(i, i + chunkSize)));
  }

  return ids.length;
}
