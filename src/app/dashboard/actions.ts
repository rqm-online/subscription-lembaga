"use server";

import { db } from "@/db";
import { absensi, santri } from "@/db/schema";
import { eq, and, gte, lte, inArray } from "drizzle-orm";
import { getLaporanAbsensi } from "../laporan-absensi/actions";
import { requireAdminAction, enforceCabangFilter } from "@/lib/auth-guard";
import { getTenantLockedFeaturesById } from "@/lib/tenant";
import { getWibDateParts, addWibDays, getWibDayBounds } from "@/lib/date";
import { loadHolidayContext, getHolidayReasonForDate } from "@/lib/libur";
import { revalidatePath } from "next/cache";
import {
  getDashboardNotificationsOverview,
  markAdminNotifRead,
  markAllAdminNotifsRead,
} from "@/lib/admin-notifications";

// Fungsi pembantu untuk mendapatkan rentang waktu WIB
function getDateBounds(startStr?: string | null, endStr?: string | null) {
  const todayWIBString = getWibDateParts().isoDateString;

  if (startStr === 'all' || endStr === 'all') {
    return {
      start: new Date("2000-01-01T00:00:00.000+07:00"),
      end: new Date("2100-01-01T23:59:59.999+07:00"),
      isAllTime: true,
      endDateStr: todayWIBString
    };
  }

  const startDateStr = startStr || todayWIBString;
  const endDateStr = endStr || todayWIBString;

  const { start } = getWibDayBounds(startDateStr);
  const { end } = getWibDayBounds(endDateStr);

  return { start, end, isAllTime: false, endDateStr };
}

export async function getDashboardStats(params?: { start?: string | null, end?: string | null }) {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  const { start, end, isAllTime, endDateStr } = getDateBounds(params?.start, params?.end);
  const startDateStr = params?.start && params.start !== 'all' ? params.start : getWibDateParts().isoDateString;
  const isSingleDay = !isAllTime && startDateStr === endDateStr;

  // 1. Get Total Santri Aktif
  const allSantri = await db
    .select({ id: santri.id, idHalaqoh: santri.idHalaqoh })
    .from(santri)
    .where(
      enforcedCabang
        ? and(eq(santri.statusSantri, "aktif"), eq(santri.idCabang, enforcedCabang))
        : eq(santri.statusSantri, "aktif")
    );
  const totalSantri = allSantri.length;

  const holidayCtx = await loadHolidayContext(enforcedCabang);
  const targetSantriCount = isSingleDay
    ? allSantri.filter(s => !getHolidayReasonForDate(holidayCtx, endDateStr, { idHalaqoh: s.idHalaqoh, isGuru: false })).length
    : totalSantri;

  // 2. Get Absensi dalam rentang (exclude archived)
  const absensiConditions = [
    gte(absensi.waktuScan, start),
    lte(absensi.waktuScan, end),
    eq(absensi.isArchived, 0),
  ];
  if (enforcedCabang) {
    absensiConditions.push(eq(santri.idCabang, enforcedCabang));
  }
  const absensiRecords = await db
    .select({
      idSantri: absensi.idSantri,
      statusKehadiran: absensi.statusKehadiran,
    })
    .from(absensi)
    .innerJoin(santri, eq(absensi.idSantri, santri.id))
    .where(and(...absensiConditions));

  const hadirSet = new Set<string>();
  const izinSakitSet = new Set<string>();

  absensiRecords.forEach(record => {
    if (record.statusKehadiran === 'hadir' || record.statusKehadiran === 'terlambat') {
      hadirSet.add(record.idSantri);
    } else if (record.statusKehadiran === 'izin' || record.statusKehadiran === 'sakit') {
      izinSakitSet.add(record.idSantri);
    }
  });
  hadirSet.forEach(id => izinSakitSet.delete(id));

  const totalHadir = hadirSet.size;
  const totalIzinSakit = izinSakitSet.size;
  const totalAlpa = Math.max(0, targetSantriCount - totalHadir - totalIzinSakit);
  const persentaseHadir = targetSantriCount > 0 ? Math.round((totalHadir / targetSantriCount) * 100) : 0;

  // 3. Get Previous Period for Trend (Only if not all-time)
  let trendData = {
    hadirDiff: 0,
    izinDiff: 0,
    alpaDiff: 0,
    persenDiff: 0,
    label: "vs sebelumnya"
  };

  if (!isAllTime) {
    const durationMs = end.getTime() - start.getTime();
    const prevStart = new Date(start.getTime() - durationMs - 1);
    const prevEnd = new Date(start.getTime() - 1);

    const prevConditions = [
      gte(absensi.waktuScan, prevStart),
      lte(absensi.waktuScan, prevEnd),
      eq(absensi.isArchived, 0),
    ];
    if (enforcedCabang) {
      prevConditions.push(eq(santri.idCabang, enforcedCabang));
    }
    const prevRecords = await db
      .select({
        idSantri: absensi.idSantri,
        statusKehadiran: absensi.statusKehadiran,
      })
      .from(absensi)
      .innerJoin(santri, eq(absensi.idSantri, santri.id))
      .where(and(...prevConditions));

    const prevHadirSet = new Set<string>();
    const prevIzinSakitSet = new Set<string>();

    prevRecords.forEach(record => {
      if (record.statusKehadiran === 'hadir' || record.statusKehadiran === 'terlambat') prevHadirSet.add(record.idSantri);
      else if (record.statusKehadiran === 'izin' || record.statusKehadiran === 'sakit') prevIzinSakitSet.add(record.idSantri);
    });
    prevHadirSet.forEach(id => prevIzinSakitSet.delete(id));

    const prevHadir = prevHadirSet.size;
    const prevIzinSakit = prevIzinSakitSet.size;
    const prevTargetCount = isSingleDay
      ? allSantri.filter(s => !getHolidayReasonForDate(holidayCtx, addWibDays(endDateStr, -1), { idHalaqoh: s.idHalaqoh, isGuru: false })).length
      : totalSantri;
    const prevAlpa = Math.max(0, prevTargetCount - prevHadir - prevIzinSakit);
    const prevPersen = prevTargetCount > 0 ? Math.round((prevHadir / prevTargetCount) * 100) : 0;

    trendData = {
      hadirDiff: totalHadir - prevHadir,
      izinDiff: totalIzinSakit - prevIzinSakit,
      alpaDiff: totalAlpa - prevAlpa,
      persenDiff: persentaseHadir - prevPersen,
      label: durationMs <= 24 * 60 * 60 * 1000 ? "vs kemarin" : "vs periode lalu"
    };
  }

  return {
    totalSantri,
    totalHadir,
    totalIzinSakit,
    totalAlpa,
    persentaseHadir,
    trendData
  };
}

export async function getWeeklyTrend(params?: { start?: string | null, end?: string | null }) {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  const { endDateStr } = getDateBounds(params?.start, params?.end);
  const firstDateStr = addWibDays(endDateStr, -6);
  const { start: rangeStart } = getWibDayBounds(firstDateStr);
  const { end: rangeEnd } = getWibDayBounds(endDateStr);

  const rangeConditions = [
    gte(absensi.waktuScan, rangeStart),
    lte(absensi.waktuScan, rangeEnd),
    eq(absensi.isArchived, 0),
    inArray(absensi.statusKehadiran, ["hadir", "terlambat"]),
  ];
  if (enforcedCabang) {
    rangeConditions.push(eq(santri.idCabang, enforcedCabang));
  }

  const records = await db
    .select({
      idSantri: absensi.idSantri,
      waktuScan: absensi.waktuScan,
    })
    .from(absensi)
    .innerJoin(santri, eq(absensi.idSantri, santri.id))
    .where(and(...rangeConditions));

  const daySets = new Map<string, Set<string>>();
  for (const r of records) {
    const dayIso = getWibDateParts(new Date(r.waktuScan)).isoDateString;
    let set = daySets.get(dayIso);
    if (!set) {
      set = new Set<string>();
      daySets.set(dayIso, set);
    }
    set.add(r.idSantri);
  }

  const result = [];
  for (let i = 6; i >= 0; i--) {
    const dStr = addWibDays(endDateStr, -i);
    const { start } = getWibDayBounds(dStr);
    const hariIndo = new Intl.DateTimeFormat('id-ID', { weekday: 'short', timeZone: 'Asia/Jakarta' }).format(start);
    result.push({
      name: hariIndo,
      hadir: daySets.get(dStr)?.size ?? 0,
    });
  }

  return result;
}

export async function getMethodDistribution(params?: { start?: string | null, end?: string | null }) {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  const { start, end } = getDateBounds(params?.start, params?.end);

  const methodConditions = [
    gte(absensi.waktuScan, start),
    lte(absensi.waktuScan, end),
    eq(absensi.isArchived, 0),
    inArray(absensi.statusKehadiran, ["hadir", "terlambat"]),
  ];
  if (enforcedCabang) {
    methodConditions.push(eq(santri.idCabang, enforcedCabang));
  }
  const records = await db
    .select({ metode: absensi.metodeScan })
    .from(absensi)
    .innerJoin(santri, eq(absensi.idSantri, santri.id))
    .where(and(...methodConditions));

  let qrCount = 0;
  let faceCount = 0;
  let manualCount = 0;

  records.forEach(r => {
    if (r.metode.toLowerCase().includes('qr')) qrCount++;
    else if (r.metode.toLowerCase().includes('wajah') || r.metode.toLowerCase().includes('face')) faceCount++;
    else manualCount++;
  });

  return [
    { name: 'QR Code', value: qrCount, fill: '#3b82f6' },
    { name: 'Pindai Wajah', value: faceCount, fill: '#10b981' },
    { name: 'Manual', value: manualCount, fill: '#f59e0b' }
  ].filter(item => item.value > 0);
}

export async function getRecentScans(params?: { start?: string | null, end?: string | null }) {
  await requireAdminAction();
  const isAllTime = params?.start === 'all';
  const hasRange = !!params?.start && !isAllTime;
  
  const type = isAllTime ? 'semua' : (hasRange ? 'kustom' : 'hari_ini');
  
  const laporan = await getLaporanAbsensi(type, params?.start || undefined, params?.end || undefined);
  
  const sorted = laporan.sort((a: any, b: any) => {
    const timeA = Math.max(
      a.waktuMasuk ? new Date(a.waktuMasuk).getTime() : 0, 
      a.waktuPulang ? new Date(a.waktuPulang).getTime() : 0
    );
    const timeB = Math.max(
      b.waktuMasuk ? new Date(b.waktuMasuk).getTime() : 0, 
      b.waktuPulang ? new Date(b.waktuPulang).getTime() : 0
    );
    
    if (timeA === 0 && timeB === 0) return a.person.namaLengkap.localeCompare(b.person.namaLengkap);
    return timeB - timeA;
  });

  return sorted.slice(0, 10).map((item: any) => ({
    id: item.person.id + item.statusKehadiran,
    waktuScan: item.waktuPulang || item.waktuMasuk || new Date().getTime(),
    metodeScan: item.metodePulang || item.metodeMasuk || '-',
    jenisAbsen: item.waktuPulang ? 'pulang' : 'masuk',
    statusKehadiran: item.statusKehadiran,
    namaSantri: item.person.namaLengkap,
    kategori: item.kategori 
  }));
}


import { fonnteTokens } from '@/db/schema';
import { checkFonnteQuota } from '@/app/pengaturan/actions';

export async function getActiveFonnteQuotaDashboard() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  try {
    const activeToken = await db.query.fonnteTokens.findFirst({
      where: enforcedCabang
        ? and(eq(fonnteTokens.isActive, true), eq(fonnteTokens.idCabang, enforcedCabang))
        : eq(fonnteTokens.isActive, true)
    });
    if (!activeToken) return null;
    
    const quotaRes = await checkFonnteQuota(activeToken.token);
    if (quotaRes.status && quotaRes.quota !== undefined) {
      return quotaRes.quota;
    }
    return null;
  } catch (e) {
    return null;
  }
}

export async function getDashboardNotificationsAction() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  const lockedFeatures = await getTenantLockedFeaturesById(enforcedCabang);
  return await getDashboardNotificationsOverview(enforcedCabang, lockedFeatures);
}

export async function markAdminNotifReadAction(id: string) {
  const session = await requireAdminAction();
  if (!id) return;
  const enforcedCabang = enforceCabangFilter(session);
  await markAdminNotifRead(id, enforcedCabang);
  revalidatePath("/dashboard");
}

export async function markAllAdminNotifsReadAction() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  await markAllAdminNotifsRead(enforcedCabang);
  revalidatePath("/dashboard");
}
