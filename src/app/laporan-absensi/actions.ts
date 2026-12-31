"use server";

import { db } from "@/db";
import { absensi, santri, halaqoh, guru, absensiGuru } from "@/db/schema";
import { eq, desc, and, gte, lte, notInArray, sql } from "drizzle-orm";
import { requireAdminAction, enforceCabangFilter, verifyAdminDeletePassword } from "@/lib/auth-guard";
import { getWibDateParts, getWibDayBounds, addWibDays } from "@/lib/date";

export type LaporanData = {
  id: string; // id_tanggal
  tanggalWIB: string; // YYYY-MM-DD
  waktuMasuk: number | null; // timestamp ms
  waktuPulang: number | null; // timestamp ms
  metodeMasuk: string | null;
  metodePulang: string | null;
  statusKehadiran: string; // status masuk (atau pulang jika masuk tidak ada/tergantung)
  kategori: 'Santri' | 'Guru';
  person: {
    id: string;
    namaLengkap: string;
    nomorInduk: string;
    halaqoh: string | null;
  }
};

export async function getLaporanAbsensi(filterPeriod: string, startDate?: string, endDate?: string) {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);

  const now = new Date();
  const wibToday = getWibDateParts(now);
  const wibDateString = wibToday.isoDateString;
  const { start: startOfTodayWIB } = getWibDayBounds(wibDateString);
  
  let startWaktu: Date | null = null;
  let endWaktu: Date | null = null;
  
  if (filterPeriod === "hari_ini") {
    startWaktu = startOfTodayWIB;
  } else if (filterPeriod === "kemarin") {
    const yesterday = addWibDays(wibDateString, -1);
    const bounds = getWibDayBounds(yesterday);
    startWaktu = bounds.start;
    endWaktu = bounds.end;
  } else if (filterPeriod === "minggu_ini") {
    startWaktu = getWibDayBounds(addWibDays(wibDateString, -6)).start;
  } else if (filterPeriod === "bulan_ini") {
    const mm = String(wibToday.month).padStart(2, '0');
    startWaktu = new Date(`${wibToday.year}-${mm}-01T00:00:00.000+07:00`);
  } else if (filterPeriod === "triwulan") {
    let targetMonth = wibToday.month - 3;
    let targetYear = wibToday.year;
    while (targetMonth < 1) {
      targetMonth += 12;
      targetYear -= 1;
    }
    startWaktu = new Date(`${targetYear}-${String(targetMonth).padStart(2, '0')}-01T00:00:00.000+07:00`);
  } else if (filterPeriod === "semester") {
    let targetMonth = wibToday.month - 6;
    let targetYear = wibToday.year;
    while (targetMonth < 1) {
      targetMonth += 12;
      targetYear -= 1;
    }
    startWaktu = new Date(`${targetYear}-${String(targetMonth).padStart(2, '0')}-01T00:00:00.000+07:00`);
  } else if (filterPeriod === "tahun_ini") {
    startWaktu = new Date(`${wibToday.year}-01-01T00:00:00.000+07:00`);
  } else if (filterPeriod === "kustom" && startDate && endDate) {
    startWaktu = new Date(`${startDate}T00:00:00.000+07:00`);
    endWaktu = new Date(`${endDate}T23:59:59.999+07:00`);
  }

  let querySantri = db
    .select({
      id: absensi.id,
      waktuScan: absensi.waktuScan,
      jenisAbsen: absensi.jenisAbsen,
      metodeScan: absensi.metodeScan,
      statusKehadiran: absensi.statusKehadiran,
      person: {
        namaLengkap: santri.namaLengkap,
        nomorInduk: santri.nomorInduk,
        idCabang: santri.idCabang,
      },
      halaqoh: halaqoh.namaHalaqoh,
      kategori: sql`'Santri'` as any
    })
    .from(absensi)
    .innerJoin(santri, eq(absensi.idSantri, santri.id))
    .leftJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id));

  const excludedStatuses = ['Izin', 'Sakit', 'Alpa', 'izin', 'sakit', 'alpa', 'IZIN', 'SAKIT', 'ALPA'];

  // Time filtering & Role filtering combined for Santri
  if (startWaktu) {
    let baseCond = [gte(absensi.waktuScan, startWaktu), eq(absensi.isArchived, 0), notInArray(absensi.statusKehadiran, excludedStatuses)];
    if (endWaktu) baseCond.push(lte(absensi.waktuScan, endWaktu));
    if (enforcedCabang) baseCond.push(eq(santri.idCabang, enforcedCabang));
    querySantri = querySantri.where(and(...baseCond)) as any;
  } else {
    if (enforcedCabang) {
      querySantri = querySantri.where(and(eq(santri.idCabang, enforcedCabang), eq(absensi.isArchived, 0), notInArray(absensi.statusKehadiran, excludedStatuses))) as any;
    } else {
      querySantri = querySantri.where(and(eq(absensi.isArchived, 0), notInArray(absensi.statusKehadiran, excludedStatuses))) as any;
    }
  }

  const resultsSantri = await querySantri.orderBy(desc(absensi.waktuScan));
  
  // Now for Guru
  // Import guru & absensiGuru models dynamically or just use them if imported
  // I need to import guru and absensiGuru at the top of the file. I will do that in the next chunk or assume they are exported.
  // Wait, I will just use raw sql if not imported, or import them. Let me check if they are imported. 
  // No, `import { absensi, santri, halaqoh } from "@/db/schema";` is at the top. I need to add `guru` and `absensiGuru` to imports!
  
  // Actually, I'll update the import at line 4 in a separate chunk.
  
  let queryGuru = db
    .select({
      id: absensiGuru.id,
      waktuScan: absensiGuru.waktuScan,
      jenisAbsen: absensiGuru.jenisAbsen,
      metodeScan: absensiGuru.metodeScan,
      statusKehadiran: absensiGuru.statusKehadiran,
      person: {
        namaLengkap: guru.namaLengkap,
        nomorInduk: guru.nip,
        idCabang: guru.idCabang,
      },
      halaqoh: sql`null` as any,
      kategori: sql`'Guru'` as any
    })
    .from(absensiGuru)
    .innerJoin(guru, eq(absensiGuru.idGuru, guru.id));
    
  if (startWaktu) {
    let baseCond = [gte(absensiGuru.waktuScan, startWaktu), eq(absensiGuru.isArchived, 0), notInArray(absensiGuru.statusKehadiran, excludedStatuses)];
    if (endWaktu) baseCond.push(lte(absensiGuru.waktuScan, endWaktu));
    if (enforcedCabang) baseCond.push(eq(guru.idCabang, enforcedCabang));
    queryGuru = queryGuru.where(and(...baseCond)) as any;
  } else {
    const baseCond = [eq(absensiGuru.isArchived, 0), notInArray(absensiGuru.statusKehadiran, excludedStatuses)];
    if (enforcedCabang) baseCond.push(eq(guru.idCabang, enforcedCabang));
    queryGuru = queryGuru.where(and(...baseCond)) as any;
  }
  
  const resultsGuru = await queryGuru.orderBy(desc(absensiGuru.waktuScan));
  
  const results = [...resultsSantri, ...resultsGuru];
  
  // Group by person.nomorInduk + date(waktuScan)
  const grouped = new Map<string, LaporanData>();

  const dateFormatterGroup = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });

  for (const r of results) {
    const d = r.waktuScan as Date;
    const dateWIB = dateFormatterGroup.format(d);
    const key = `${r.kategori}_${r.person.nomorInduk}_${dateWIB}`;

    if (!grouped.has(key)) {
      grouped.set(key, {
        id: key,
        tanggalWIB: dateWIB,
        waktuMasuk: null,
        waktuPulang: null,
        metodeMasuk: null,
        metodePulang: null,
        statusKehadiran: r.statusKehadiran, // default status
        kategori: r.kategori === 'Guru' ? 'Guru' : 'Santri',
        person: {
          id: r.person.nomorInduk, // uniquely identify
          namaLengkap: r.person.namaLengkap,
          nomorInduk: r.person.nomorInduk,
          halaqoh: r.halaqoh
        }
      });
    }

    const group = grouped.get(key)!;
    if (r.jenisAbsen === 'masuk') {
      group.waktuMasuk = d.getTime();
      group.metodeMasuk = r.metodeScan;
      // Gunakan status kehadiran masuk sebagai status utama karena itu yang terpenting (telat/hadir)
      group.statusKehadiran = r.statusKehadiran; 
    } else if (r.jenisAbsen === 'pulang') {
      group.waktuPulang = d.getTime();
      group.metodePulang = r.metodeScan;
    }
  }

  return Array.from(grouped.values()).sort((a, b) => {
    // sort desc by tanggalWIB then waktuMasuk
    if (a.tanggalWIB !== b.tanggalWIB) {
      return b.tanggalWIB.localeCompare(a.tanggalWIB);
    }
    const aTime = Math.max(a.waktuMasuk || 0, a.waktuPulang || 0);
    const bTime = Math.max(b.waktuMasuk || 0, b.waktuPulang || 0);
    return bTime - aTime;
  });
}
export async function archiveSemuaAbsensi() {
  const session = await requireAdminAction();
  if (session.user.role !== "superadmin") {
    return { success: false, message: "Hanya Superadmin yang dapat melakukan arsip data." };
  }

  try {
    await db.update(absensi).set({ isArchived: 1 });
    await db.update(absensiGuru).set({ isArchived: 1 });
    return { success: true };
  } catch (e: unknown) {
    if (e instanceof Error) return { success: false, message: e.message };
    return { success: false, message: "Terjadi kesalahan internal." };
  }
}

export async function deleteSemuaAbsensi(password: string) {
  const session = await requireAdminAction();
  if (session.user.role !== "superadmin") {
    return { success: false, message: "Hanya Superadmin yang dapat menghapus data permanen." };
  }

  if (!verifyAdminDeletePassword(password)) {
    return { success: false, message: "Password salah." };
  }

  try {
    await db.delete(absensi);
    await db.delete(absensiGuru);
    return { success: true };
  } catch (e: unknown) {
    if (e instanceof Error) return { success: false, message: e.message };
    return { success: false, message: "Terjadi kesalahan internal." };
  }
}
