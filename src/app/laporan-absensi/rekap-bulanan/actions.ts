"use server";

import { db } from "@/db";
import { halaqoh, santri, absensi, perizinanSantri } from "@/db/schema";
import { and, eq, gte, lte, asc } from "drizzle-orm";
import { enforceCabangFilter, requireAdminAction } from "@/lib/auth-guard";
import { getWibMonthBounds, getWibDateParts } from "@/lib/date";
import { loadHolidayContext, getHolidayReasonForDate } from "@/lib/libur";

export async function getHalaqohOptions() {
  const session = await requireAdminAction({ feature: "laporan.rekap_bulanan" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    const data = await db.select({
      id: halaqoh.id,
      namaHalaqoh: halaqoh.namaHalaqoh
    }).from(halaqoh)
      .where(enforcedCabang ? eq(halaqoh.idCabang, enforcedCabang) : undefined)
      .orderBy(asc(halaqoh.namaHalaqoh));
    return { success: true, data };
  } catch (error) {
    console.error(error);
    return { success: false, data: [] };
  }
}

export type RekapSantriRow = {
  id: string;
  nomorInduk: string;
  namaLengkap: string;
  jenisKelamin: string;
  kehadiran: Record<number, string>; // day -> status ('hadir', 'izin', 'sakit', 'alpa')
  total: { hadir: number; izin: number; sakit: number; alpa: number };
};

export async function getRekapBulananData(bulan: number, tahun: number, idHalaqoh: string) {
  const session = await requireAdminAction({ feature: "laporan.rekap_bulanan" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    if (enforcedCabang) {
      const [h] = await db
        .select({ id: halaqoh.id })
        .from(halaqoh)
        .where(and(eq(halaqoh.id, idHalaqoh), eq(halaqoh.idCabang, enforcedCabang)))
        .limit(1);
      if (!h) {
        return { success: true, data: [] };
      }
    }

    // 1. Dapatkan daftar santri aktif di halaqah tersebut
    const daftarSantri = await db.select({
      id: santri.id,
      nomorInduk: santri.nomorInduk,
      namaLengkap: santri.namaLengkap,
      jenisKelamin: santri.jenisKelamin,
    }).from(santri)
      .where(
        enforcedCabang
          ? and(eq(santri.idHalaqoh, idHalaqoh), eq(santri.statusSantri, "aktif"), eq(santri.idCabang, enforcedCabang))
          : and(eq(santri.idHalaqoh, idHalaqoh), eq(santri.statusSantri, "aktif"))
      )
      .orderBy(asc(santri.namaLengkap));

    if (daftarSantri.length === 0) {
      return { success: true, data: [] };
    }

    const { start: startOfMonth, end: endOfMonth, daysInMonth } = getWibMonthBounds(bulan, tahun);

    const absensiRecords = await db.select({
      idSantri: absensi.idSantri,
      waktuScan: absensi.waktuScan,
      statusKehadiran: absensi.statusKehadiran,
      metodeScan: absensi.metodeScan,
      jenisAbsen: absensi.jenisAbsen,
    }).from(absensi)
      .where(and(
        gte(absensi.waktuScan, startOfMonth),
        lte(absensi.waktuScan, endOfMonth),
        eq(absensi.jenisAbsen, 'masuk'),
        eq(absensi.isArchived, 0)
      ));

    // Dapatkan data perizinanSantri untuk menjamin akurasi Laporan Perizinan
    const perizinanRecords = await db.select({
      idSantri: perizinanSantri.idSantri,
      kategori: perizinanSantri.kategori,
      tanggalMulai: perizinanSantri.tanggalMulai,
      tanggalSelesai: perizinanSantri.tanggalSelesai
    }).from(perizinanSantri)
      .where(and(
        lte(perizinanSantri.tanggalMulai, endOfMonth),
        gte(perizinanSantri.tanggalSelesai, startOfMonth)
      ));

    // 3. Susun data rekap per santri
    const santriMap = new Map<string, RekapSantriRow>();
    
    for (const s of daftarSantri) {
      santriMap.set(s.id, {
        id: s.id,
        nomorInduk: s.nomorInduk,
        namaLengkap: s.namaLengkap,
        jenisKelamin: s.jenisKelamin || 'L',
        kehadiran: {},
        total: { hadir: 0, izin: 0, sakit: 0, alpa: 0 }
      });
    }

    // Isi dari absensi (Hadir) menggunakan hari kalender WIB (Asia/Jakarta)
    const autoAlpaDays = new Map<string, Set<number>>();
    for (const r of absensiRecords) {
      if (!santriMap.has(r.idSantri)) continue;
      const row = santriMap.get(r.idSantri)!;
      const day = getWibDateParts(r.waktuScan).day;
      const status = r.statusKehadiran.toLowerCase();
      row.kehadiran[day] = status;
      if (status === 'alpa' && r.metodeScan === 'sistem') {
        if (!autoAlpaDays.has(r.idSantri)) autoAlpaDays.set(r.idSantri, new Set());
        autoAlpaDays.get(r.idSantri)!.add(day);
      }
    }

    // Timpa dari perizinan (Izin/Sakit) untuk memastikan sangat akurat
    for (const p of perizinanRecords) {
      if (!santriMap.has(p.idSantri)) continue;
      const row = santriMap.get(p.idSantri)!;
      const status = p.kategori.toLowerCase(); // 'izin' atau 'sakit'
      
      const pStartStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(p.tanggalMulai);
      const pEndStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(p.tanggalSelesai);
      
      for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${tahun}-${String(bulan).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        if (dateStr >= pStartStr && dateStr <= pEndStr) {
          row.kehadiran[day] = status;
        }
      }
    }

    // 4. Pengaturan Hari Libur (Global, Parsial Halaqah, Mode Sleep) & Auto-Alpa
    const holidayCtx = await loadHolidayContext(enforcedCabang);
    const monthHolidays: Record<number, string> = {};

    // Gunakan tanggal WIB agar tidak terkena bug zona waktu server (Vercel UTC)
    const todayStrWib = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${tahun}-${String(bulan).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const holidayReason = getHolidayReasonForDate(holidayCtx, dateStr, { idHalaqoh, isGuru: false });
      const isHoliday = Boolean(holidayReason);

      if (holidayReason) {
        monthHolidays[day] = holidayReason;
        // Jika ada alpa otomatis sistem yang telanjur tercatat pada hari libur, jangan tampilkan di rekap
        Array.from(santriMap.values()).forEach(row => {
          if (row.kehadiran[day] === 'alpa' && autoAlpaDays.get(row.id)?.has(day)) {
            delete row.kehadiran[day];
          }
        });
      }

      // Hanya auto-alpa jika harinya sudah lewat 23:59 WIB (berarti secara kalender string YYYY-MM-DD, nilainya < today)
      const isStrictlyPast = dateStr < todayStrWib;

      if (isStrictlyPast && !isHoliday) {
        Array.from(santriMap.values()).forEach(row => {
          if (!row.kehadiran[day]) {
            row.kehadiran[day] = 'alpa';
          }
        });
      }
    }

    // 5. Hitung Total
    const finalData = Array.from(santriMap.values()).map(row => {
      let h = 0, i = 0, s = 0, a = 0;
      
      for (let day = 1; day <= daysInMonth; day++) {
        const stat = row.kehadiran[day];
        if (stat === 'hadir' || stat === 'terlambat') h++;
        else if (stat === 'izin') i++;
        else if (stat === 'sakit') s++;
        else if (stat === 'alpa') a++;
      }
      
      row.total = { hadir: h, izin: i, sakit: s, alpa: a };
      return row;
    });

    return { success: true, data: finalData, holidays: monthHolidays };
  } catch (error) {
    console.error(error);
    return { success: false, data: [], message: "Gagal memuat rekap bulanan" };
  }
}

export async function updateGender(idSantri: string, jenisKelamin: string) {
  const session = await requireAdminAction({ feature: "laporan.rekap_bulanan" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    await db
      .update(santri)
      .set({ jenisKelamin })
      .where(
        enforcedCabang
          ? and(eq(santri.id, idSantri), eq(santri.idCabang, enforcedCabang))
          : eq(santri.id, idSantri)
      );
    return { success: true };
  } catch (err) {
    console.error(err);
    return { success: false };
  }
}

import { v4 as uuidv4 } from "uuid";

export async function updateAbsensiManual(idSantri: string, tanggalStr: string, status: string) {
  const session = await requireAdminAction({ feature: "laporan.rekap_bulanan" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    if (enforcedCabang) {
      const [s] = await db
        .select({ id: santri.id })
        .from(santri)
        .where(and(eq(santri.id, idSantri), eq(santri.idCabang, enforcedCabang)))
        .limit(1);
      if (!s) return { success: false };
    }
    const tStr = tanggalStr.substring(0, 10);
    const startOfDay = new Date(`${tStr}T00:00:00+07:00`);
    const endOfDay = new Date(`${tStr}T23:59:59.999+07:00`);

    // Hapus data absensi masuk (atau semua absensi harian) pada hari tersebut untuk santri ini
    await db.delete(absensi).where(and(
      eq(absensi.idSantri, idSantri),
      gte(absensi.waktuScan, startOfDay),
      lte(absensi.waktuScan, endOfDay)
    ));

    // Jika status tidak kosong, insert absensi baru
    if (status) {
      // Kita set waktuScan ke tengah hari (12:00 WIB) agar aman
      const waktuScan = new Date(`${tStr}T12:00:00+07:00`);

      await db.insert(absensi).values({
        id: uuidv4(),
        idSantri,
        waktuScan,
        metodeScan: 'Manual Admin',
        jenisAbsen: 'masuk',
        statusKehadiran: status
      });
    }

    return { success: true };
  } catch (err) {
    console.error(err);
    return { success: false };
  }
}
