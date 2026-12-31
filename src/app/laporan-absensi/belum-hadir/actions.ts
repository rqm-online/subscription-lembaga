"use server";

import { db } from "@/db";
import { absensi, santri, halaqoh, sesiAbsensi, keluarga } from "@/db/schema";
import { eq, gte, and, asc } from "drizzle-orm";
import { requireAdminAction, enforceCabangFilter } from "@/lib/auth-guard";
import { loadHolidayContext, getHolidayReasonAtInstant } from "@/lib/libur";

export async function getSesiOptions() {
  const session = await requireAdminAction({ feature: "laporan.belum_hadir" });
  const enforcedCabang = enforceCabangFilter(session);
  const result = await db.select({
    id: sesiAbsensi.id,
    namaSesi: sesiAbsensi.namaSesi,
    jamMulai: sesiAbsensi.waktuMulaiMasuk,
  }).from(sesiAbsensi)
    .where(enforcedCabang ? eq(sesiAbsensi.idCabang, enforcedCabang) : undefined)
    .orderBy(asc(sesiAbsensi.waktuMulaiMasuk));
  
  return result;
}

export async function getSantriBelumHadir(idSesi?: string) {
  const session = await requireAdminAction({ feature: "laporan.belum_hadir" });
  const enforcedCabang = enforceCabangFilter(session);

  // Format WIB Start of Today
  const now = new Date();
  const dateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
  const wibDateString = dateFormatter.format(now);
  const startOfTodayWIB = new Date(`${wibDateString}T00:00:00.000+07:00`);

  // 1. Get all santri IDs that already have a record today (masuk, pulang, izin, alpa) - exclude archived
  const attendedRecords = await db.select({
    idSantri: absensi.idSantri
  })
  .from(absensi)
  .where(and(eq(absensi.isArchived, 0), gte(absensi.waktuScan, startOfTodayWIB)));

  const attendedIds = new Set(attendedRecords.map(r => r.idSantri));

  // 2. Fetch active santri (filter by cabang if applicable, and by sesi if provided)
  const conditions = [eq(santri.statusSantri, 'aktif')];
  if (enforcedCabang) {
    conditions.push(eq(santri.idCabang, enforcedCabang));
  }
  if (idSesi) {
    conditions.push(eq(santri.idSesiAbsensi, idSesi));
  }

  const allActiveSantri = await db.select({
    id: santri.id,
    nomorInduk: santri.nomorInduk,
    namaLengkap: santri.namaLengkap,
    idHalaqoh: santri.idHalaqoh,
    halaqoh: halaqoh.namaHalaqoh,
    sesi: sesiAbsensi.namaSesi,
  })
  .from(santri)
  .leftJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id))
  .leftJoin(sesiAbsensi, eq(santri.idSesiAbsensi, sesiAbsensi.id))
  .where(and(...conditions));

  // 3. Filter out those who attended or whose halaqah / school is on holiday
  const holidayCtx = await loadHolidayContext(enforcedCabang);
  const belumHadir = allActiveSantri.filter(s => {
    if (attendedIds.has(s.id)) return false;
    if (getHolidayReasonAtInstant(holidayCtx, now, { idHalaqoh: s.idHalaqoh, isGuru: false })) return false;
    return true;
  });

  // 4. Get log pesan manual
  const logs = await db.select({
    idSantri: logPesanManual.idSantri,
    status: logPesanManual.status
  }).from(logPesanManual).where(
    and(
      eq(logPesanManual.tanggal, wibDateString),
      eq(logPesanManual.jenis, 'belum_hadir')
    )
  );

  const logMap = new Map(logs.map(l => [l.idSantri, l.status]));

  // Add statusPesan
  const belumHadirWithStatus = belumHadir.map(s => ({
    ...s,
    statusPesan: logMap.get(s.id) || null
  }));

  // 5. Sort by namaLengkap
  belumHadirWithStatus.sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap));

  return belumHadirWithStatus;
}

import { v4 as uuidv4 } from "uuid";
import { logPesanManual } from "@/db/schema";
import { sendTemplatedMessage } from "@/lib/fonnte";

export async function sendPesanBelumHadir(idSantri: string) {
  const session = await requireAdminAction({ feature: "laporan.belum_hadir" });
  const enforcedCabang = enforceCabangFilter(session);

  // Get santri details
  const [s] = await db.select({
    id: santri.id,
    idCabang: santri.idCabang,
    namaLengkap: santri.namaLengkap,
    nomorInduk: santri.nomorInduk,
    kontakOrtu: santri.kontakOrtu,
    halaqoh: halaqoh.namaHalaqoh,
  })
  .from(santri)
  .leftJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id))
  .where(
    enforcedCabang
      ? and(eq(santri.id, idSantri), eq(santri.idCabang, enforcedCabang))
      : eq(santri.id, idSantri)
  );

  if (!s) return { success: false, message: "Santri tidak ditemukan" };
  if (!s.kontakOrtu) return { success: false, message: "Nomor WhatsApp tidak tersedia" };

  const now = new Date();
  const dateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
  const wibDateString = dateFormatter.format(now);

  // Check if already sent today
  const [existingLog] = await db.select().from(logPesanManual).where(
    and(
      eq(logPesanManual.idSantri, idSantri),
      eq(logPesanManual.tanggal, wibDateString),
      eq(logPesanManual.jenis, 'belum_hadir')
    )
  );

  if (existingLog && existingLog.status !== 'gagal' && existingLog.status !== 'failed' && existingLog.status !== 'disconnect') {
    return { success: false, message: "Pesan sudah dikirim hari ini" };
  }

  const timeFormatter = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
  const timeStr = timeFormatter.format(now);

  const payload = {
    namaSantri: s.namaLengkap,
    waktu: timeStr,
    tanggal: wibDateString,
    halaqah: s.halaqoh || "-",
    nis: s.nomorInduk || "-",
    idCabang: s.idCabang || enforcedCabang || null,
  };

  const result = await sendTemplatedMessage(s.kontakOrtu, "reminder_absen", payload);
  
  if (result && result.success) {
    let fonnteId = (result as any).fonnteId || null;
    
    if (existingLog) {
      await db.update(logPesanManual).set({
        fonnteId: fonnteId,
        status: 'terkirim',
        updatedAt: now
      }).where(eq(logPesanManual.id, existingLog.id));
    } else {
      await db.insert(logPesanManual).values({
        id: uuidv4(),
        idSantri: idSantri,
        fonnteId: fonnteId,
        jenis: 'belum_hadir',
        tanggal: wibDateString,
        status: 'terkirim',
        createdAt: now,
        updatedAt: now
      });
    }
    return { success: true, message: "Pesan berhasil dikirim" };
  } else {
    // If failed
    if (existingLog) {
      await db.update(logPesanManual).set({
        status: 'gagal',
        updatedAt: now
      }).where(eq(logPesanManual.id, existingLog.id));
    } else {
      await db.insert(logPesanManual).values({
        id: uuidv4(),
        idSantri: idSantri,
        jenis: 'belum_hadir',
        tanggal: wibDateString,
        status: 'gagal',
        createdAt: now,
        updatedAt: now
      });
    }
    return { success: false, message: result?.message || "Gagal mengirim pesan" };
  }
}

