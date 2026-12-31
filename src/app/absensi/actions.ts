"use server";

import { db } from "@/db";
import { absensi, absensiGuru, santri, guru, halaqoh, sesiAbsensi, perizinanSantri } from "@/db/schema";
import { eq, or, and, desc, between, lte, gte, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { sendTemplatedMessage } from "@/lib/fonnte";
import { after } from "next/server";
import { requireKioskOrAdminAction, enforceCabangFilter } from "@/lib/auth-guard";

import { formatTimeID, formatDateID, getWibDateParts, getWibDayBounds } from "@/lib/date";
import { loadHolidayContext, getHolidayReasonAtInstant } from "@/lib/libur";

export async function recordAbsensiByQR(kodeQr: string, jenisAbsen: 'masuk' | 'pulang') {
  const { kioskIdCabang } = await requireKioskOrAdminAction();
  let searchKey = kodeQr;

  // Deteksi format kartu lama: {"id":"S<NIS>","type":"santri"} atau sejenisnya
  // Menggunakan regex untuk mengekstrak NIS setelah huruf "S"
  const legacyMatch = kodeQr.match(/"id"\s*[:=]\s*"S(\d+)"/i);
  if (legacyMatch && legacyMatch[1]) {
    searchKey = legacyMatch[1]; // Ambil NIS-nya saja
  }

  // 1. Cari santri atau guru berdasarkan kode QR (exact match) atau Nomor Induk/NIP (fallback)
  const santriQrCond = or(eq(santri.kodeQr, searchKey), eq(santri.nomorInduk, searchKey));
  const [santriData] = await db.select().from(santri).where(
    kioskIdCabang ? and(santriQrCond, eq(santri.idCabang, kioskIdCabang)) : santriQrCond
  );
  
  if (santriData) {
    return await recordAbsensiById(santriData.id, jenisAbsen, 'qr', 'hadir');
  }

  const guruQrCond = or(eq(guru.kodeQr, searchKey), eq(guru.nip, searchKey));
  const [guruData] = await db.select().from(guru).where(
    kioskIdCabang ? and(guruQrCond, eq(guru.idCabang, kioskIdCabang)) : guruQrCond
  );
  
  if (guruData) {
    return await recordAbsensiGuruById(guruData.id, jenisAbsen, 'qr', 'hadir');
  }

  return { success: false, message: "QR Code tidak terdaftar" };
}

export async function recordAbsensiById(idSantriOrGuru: string, jenisAbsen: string, metode: string, statusKehadiran: string) {
  const { kioskIdCabang } = await requireKioskOrAdminAction();
  // Cek Guru dulu (karena ini fallback jika id dari Pindai Wajah)
  const [guruData] = await db.select().from(guru).where(eq(guru.id, idSantriOrGuru));
  if (guruData) {
    return await recordAbsensiGuruById(guruData.id, jenisAbsen, metode, statusKehadiran);
  }

  const [santriData] = await db.select().from(santri).where(eq(santri.id, idSantriOrGuru));
  if (!santriData) return { success: false, message: "ID tidak ditemukan" };
  if (kioskIdCabang && santriData.idCabang !== kioskIdCabang) {
    return { success: false, message: "Santri tidak terdaftar pada lembaga ini" };
  }
  if (santriData.statusSantri !== 'aktif') {
    return { success: false, message: "Santri sudah tidak aktif / alumni" };
  }
  
  const idSantri = idSantriOrGuru;

  const now = new Date();
  const wibParts = getWibDateParts(now);
  const wibDateString = wibParts.isoDateString;
  const { start: startOfDayWIB, end: endOfDayWIB } = getWibDayBounds(wibDateString);

  // --- CEK HARI AKTIF, LIBUR GLOBAL/PARSIAL, & MODE SLEEP ---
  const holidayCtx = await loadHolidayContext(santriData.idCabang);
  const liburReason = getHolidayReasonAtInstant(holidayCtx, now, {
    idHalaqoh: santriData.idHalaqoh,
    isGuru: false,
  });
  if (liburReason) {
    return { success: false, message: `Sistem absensi libur: ${liburReason}` };
  }
  
    // Cek apakah santri sedang dalam masa izin/sakit
    const activeIzin = await db.select().from(perizinanSantri).where(
      and(
        eq(perizinanSantri.idSantri, idSantri),
        lte(perizinanSantri.tanggalMulai, endOfDayWIB),
        gte(perizinanSantri.tanggalSelesai, startOfDayWIB)
      )
    ).limit(1);

    if (activeIzin.length > 0) {
      return { success: false, message: `Santri sedang dalam masa ${activeIzin[0].kategori} (${activeIzin[0].keterangan})` };
    }

    // -----------------------------

  // Cek apakah sudah absen (masuk/pulang) hari ini (kecuali data diarsipkan)
  const existingAbsen = await db.select().from(absensi).where(
    and(
      eq(absensi.idSantri, idSantri),
      eq(absensi.jenisAbsen, jenisAbsen),
      eq(absensi.isArchived, 0),
      between(absensi.waktuScan, startOfDayWIB, endOfDayWIB)
    )
  );

  if (existingAbsen.length > 0) {
    return { success: false, message: `Sudah absen ${jenisAbsen} hari ini` };
  }

  // Jika jenisAbsen adalah 'pulang', pastikan sudah ada absen 'masuk' hari ini
  if (jenisAbsen === 'pulang') {
    const absenMasuk = await db.select().from(absensi).where(
      and(
        eq(absensi.idSantri, idSantri),
        eq(absensi.jenisAbsen, 'masuk'),
        eq(absensi.isArchived, 0),
        between(absensi.waktuScan, startOfDayWIB, endOfDayWIB)
      )
    );

    if (absenMasuk.length === 0) {
      // Trigger gagal_absen_masuk if no check-in exists
      const payload = {
        namaSantri: santriData.namaLengkap,
        nis: santriData.nomorInduk || "-",
        waktu: formatTimeID(now),
        tanggal: formatDateID(now),
        halaqah: "Belum Ada Halaqoh",
        keterangan: "Gagal Pulang, Belum Absen Masuk"
      };
      const [h] = santriData.idHalaqoh ? await db.select().from(halaqoh).where(eq(halaqoh.id, santriData.idHalaqoh)) : [null];
      if (h) payload.halaqah = h.namaHalaqoh;

      after(async () => {
        await sendTemplatedMessage(santriData.kontakOrtu, "gagal_absen_masuk", { ...payload, idCabang: santriData.idCabang });
      });
      
      return { success: false, message: "Absen gagal, silakan melakukan absen masuk" };
    }
  }

  let statusFinal = statusKehadiran;
  let isLupaAbsenMasuk = false;

  // Logika Sesi Absensi untuk menentukan Terlambat atau Pulang Cepat
  // Hanya dihitung jika status awal adalah 'hadir' atau 'pulang' (bukan sakit/izin/manual override)
  if ((statusKehadiran === 'hadir' || statusKehadiran === 'pulang') && santriData.idSesiAbsensi) {
    const [sesiData] = await db.select().from(sesiAbsensi).where(eq(sesiAbsensi.id, santriData.idSesiAbsensi));
    
    if (sesiData) {
      // Dapatkan jam saat ini dalam timezone WIB (Asia/Jakarta) format 24 jam (HH:mm)
      const currentHHmm = wibParts.hhmm;

      if (sesiData.waktuTutup && currentHHmm > sesiData.waktuTutup) {
        return { success: false, message: `Sesi absensi ${sesiData.namaSesi} sudah ditutup (batas ${sesiData.waktuTutup} WIB)` };
      }
      
      if (jenisAbsen === 'masuk') {
        if (currentHHmm >= sesiData.waktuMulaiPulang) {
          statusFinal = 'terlambat';
          isLupaAbsenMasuk = true;
        } else if (currentHHmm > sesiData.waktuBatasMasuk) {
          statusFinal = 'terlambat';
        } else {
          statusFinal = 'hadir';
        }
      } else if (jenisAbsen === 'pulang') {
        if (currentHHmm < sesiData.waktuNormalPulang) {
          statusFinal = 'pulang cepat';
        } else {
          statusFinal = 'pulang';
        }
      }
    }
  } else if (jenisAbsen === 'pulang' && statusKehadiran === 'hadir') {
    // Fallback jika tidak ada sesi tapi jenis absennya pulang
    statusFinal = 'pulang';
  }

  await db.insert(absensi).values({
    id: uuidv4(),
    idSantri,
    waktuScan: now,
    metodeScan: metode,
    statusKehadiran: statusFinal,
    jenisAbsen
  });

  // Determine jenisPesan
  let jenisPesan = "";
  if (jenisAbsen === "masuk") {
    if (isLupaAbsenMasuk) jenisPesan = "lupa_absen_masuk";
    else if (statusFinal === "terlambat") jenisPesan = "absen_telat";
    else jenisPesan = "absen_masuk";
  } else if (jenisAbsen === "pulang") {
    if (statusFinal === "pulang cepat") jenisPesan = "absen_pulang_cepat";
    else jenisPesan = "absen_pulang";
  }

  if (jenisPesan) {
    const [halaqohData] = santriData.idHalaqoh 
      ? await db.select().from(halaqoh).where(eq(halaqoh.id, santriData.idHalaqoh)) 
      : [null];

    const payload = {
      namaSantri: santriData.namaLengkap,
      nis: santriData.nomorInduk || "-",
      waktu: formatTimeID(now),
      tanggal: formatDateID(now),
      halaqah: halaqohData ? halaqohData.namaHalaqoh : "Belum Ada Halaqoh",
      keterangan: "-",
      idCabang: santriData.idCabang
    };
    
    // Menggunakan after() agar proses absensi tidak terblokir menunggu response WhatsApp API
    after(async () => {
      await sendTemplatedMessage(santriData.kontakOrtu, jenisPesan, payload);
    });
  }

  // revalidatePath("/");
  // revalidatePath("/absensi/manual");
  return { success: true, data: { namaLengkap: santriData.namaLengkap, waktu: formatTimeID(now) } };
}

export async function recordAbsensiGuruById(idGuru: string, jenisAbsen: string, metode: string, statusKehadiran: string) {
  const { kioskIdCabang } = await requireKioskOrAdminAction();
  const [guruData] = await db.select().from(guru).where(eq(guru.id, idGuru));
  if (!guruData) return { success: false, message: "Guru tidak ditemukan" };
  if (kioskIdCabang && guruData.idCabang !== kioskIdCabang) {
    return { success: false, message: "Guru tidak terdaftar pada lembaga ini" };
  }
  if (!guruData.statusAktif) return { success: false, message: "Akun guru berstatus non-aktif" };

  const now = new Date();
  const wibDateString = getWibDateParts(now).isoDateString;
  const { start: startOfDayWIB, end: endOfDayWIB } = getWibDayBounds(wibDateString);

  // --- CEK HARI AKTIF, LIBUR GLOBAL, & MODE SLEEP (jika termasuk guru) ---
  const holidayCtx = await loadHolidayContext(guruData.idCabang);
  const liburReason = getHolidayReasonAtInstant(holidayCtx, now, { isGuru: true });
  if (liburReason) {
    return { success: false, message: `Sistem absensi guru libur: ${liburReason}` };
  }

  // Cek apakah sudah absen hari ini (kecuali arsip)
  const existingAbsen = await db.select().from(absensiGuru).where(
    and(
      eq(absensiGuru.idGuru, idGuru),
      eq(absensiGuru.jenisAbsen, jenisAbsen),
      eq(absensiGuru.isArchived, 0),
      between(absensiGuru.waktuScan, startOfDayWIB, endOfDayWIB)
    )
  );

  if (existingAbsen.length > 0) {
    return { success: false, message: `Sudah absen ${jenisAbsen} hari ini` };
  }

  await db.insert(absensiGuru).values({
    id: uuidv4(),
    idGuru,
    waktuScan: now,
    metodeScan: metode,
    statusKehadiran: 'hadir',
    jenisAbsen
  });

  const payload = {
    namaSantri: guruData.namaLengkap, // menggunakan template yang sama [NAMA_SANTRI]
    nis: guruData.nip || "-",
    waktu: formatTimeID(now),
    tanggal: formatDateID(now),
    halaqah: "Pengurus/Guru",
    keterangan: "-",
    idCabang: guruData.idCabang
  };
  
  // Trigger notif khusus guru
  const jenisPesan = jenisAbsen === "masuk" ? "absen_guru_masuk" : "absen_guru_pulang";
  after(async () => {
    await sendTemplatedMessage(guruData.kontakWa, jenisPesan, payload);
  });

  // revalidatePath("/");
  return { success: true, data: { namaLengkap: guruData.namaLengkap, waktu: formatTimeID(now) } };
}

export async function getSantriForManualAbsen() {
  const { adminSession, kioskIdCabang } = await requireKioskOrAdminAction();
  const enforcedCabang = adminSession ? enforceCabangFilter(adminSession) : kioskIdCabang;

  const now = new Date();
  const dateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
  const wibDateString = dateFormatter.format(now);
  const startOfDayWIB = new Date(`${wibDateString}T00:00:00.000+07:00`);
  const endOfDayWIB = new Date(`${wibDateString}T23:59:59.999+07:00`);

  const santriConditions = [eq(santri.statusSantri, 'aktif')];
  if (enforcedCabang) {
    santriConditions.push(eq(santri.idCabang, enforcedCabang));
  }

  const guruConditions = [eq(guru.statusAktif, true)];
  if (enforcedCabang) {
    guruConditions.push(eq(guru.idCabang, enforcedCabang));
  }

  const santriList = await db
    .select({
      id: santri.id,
      namaLengkap: santri.namaLengkap,
      nomorInduk: santri.nomorInduk,
      halaqoh: halaqoh.namaHalaqoh,
    })
    .from(santri)
    .leftJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id))
    .where(and(...santriConditions))
    .orderBy(desc(santri.id));

  const guruList = await db
    .select({
      id: guru.id,
      namaLengkap: guru.namaLengkap,
      nomorInduk: guru.nip,
    })
    .from(guru)
    .where(and(...guruConditions))
    .orderBy(desc(guru.id));

  const todayAbsensi = await db.select()
    .from(absensi)
    .where(and(eq(absensi.isArchived, 0), between(absensi.waktuScan, startOfDayWIB, endOfDayWIB)));
    
  const todayAbsensiGuru = await db.select()
    .from(absensiGuru)
    .where(and(eq(absensiGuru.isArchived, 0), between(absensiGuru.waktuScan, startOfDayWIB, endOfDayWIB)));

  const activeIzin = await db.select().from(perizinanSantri).where(
    and(
      lte(perizinanSantri.tanggalMulai, endOfDayWIB),
      gte(perizinanSantri.tanggalSelesai, startOfDayWIB)
    )
  );

  const formattedSantri = santriList.map(s => {
    const masuk = todayAbsensi.find(a => a.idSantri === s.id && a.jenisAbsen === 'masuk');
    const pulang = todayAbsensi.find(a => a.idSantri === s.id && a.jenisAbsen === 'pulang');
    const izin = activeIzin.find(i => i.idSantri === s.id);

    let status: "belum_absen" | "sudah_masuk" | "sudah_pulang" | "izin" | "sakit" = "belum_absen";
    if (izin) status = (izin.kategori.toLowerCase() === "sakit" ? "sakit" : "izin");
    else if (pulang) status = "sudah_pulang";
    else if (masuk) status = "sudah_masuk";

    return {
      ...s,
      kategori: "Santri",
      statusHariIni: status,
      waktuMasuk: masuk ? formatTimeID(masuk.waktuScan) : null,
      waktuPulang: pulang ? formatTimeID(pulang.waktuScan) : null,
    };
  });

  const formattedGuru = guruList.map(g => {
    const masuk = todayAbsensiGuru.find(a => a.idGuru === g.id && a.jenisAbsen === 'masuk');
    const pulang = todayAbsensiGuru.find(a => a.idGuru === g.id && a.jenisAbsen === 'pulang');

    let status: "belum_absen" | "sudah_masuk" | "sudah_pulang" | "izin" | "sakit" = "belum_absen";
    if (pulang) status = "sudah_pulang";
    else if (masuk) status = "sudah_masuk";

    return {
      ...g,
      halaqoh: "Guru",
      kategori: "Guru",
      statusHariIni: status,
      waktuMasuk: masuk ? formatTimeID(masuk.waktuScan) : null,
      waktuPulang: pulang ? formatTimeID(pulang.waktuScan) : null,
    };
  });

  return [...formattedSantri, ...formattedGuru];
}

export interface RiwayatScanAbsenItem {
  id: string;
  namaLengkap: string;
  nomorInduk: string;
  kategori: "Santri" | "Guru";
  halaqoh: string;
  jenisAbsen: "masuk" | "pulang";
  statusKehadiran: string;
  metodeScan: string;
  waktu: string;
  waktuMs: number;
}

const KIOSK_SCAN_METHODS = ["qr", "manual", "wajah"];

export async function getRiwayatScanAbsenHariIni(): Promise<{
  success: boolean;
  tanggalLabel: string;
  items: RiwayatScanAbsenItem[];
  message?: string;
}> {
  try {
    const { adminSession, kioskIdCabang } = await requireKioskOrAdminAction();
    const enforcedCabang = adminSession ? enforceCabangFilter(adminSession) : kioskIdCabang;

    const now = new Date();
    const { isoDateString } = getWibDateParts(now);
    const { start: startOfDayWIB, end: endOfDayWIB } = getWibDayBounds(isoDateString);

    const santriConditions = [
      eq(absensi.isArchived, 0),
      inArray(absensi.jenisAbsen, ["masuk", "pulang"]),
      inArray(absensi.metodeScan, KIOSK_SCAN_METHODS),
      between(absensi.waktuScan, startOfDayWIB, endOfDayWIB),
    ];
    if (enforcedCabang) {
      santriConditions.push(eq(santri.idCabang, enforcedCabang));
    }

    const guruConditions = [
      eq(absensiGuru.isArchived, 0),
      inArray(absensiGuru.jenisAbsen, ["masuk", "pulang"]),
      inArray(absensiGuru.metodeScan, KIOSK_SCAN_METHODS),
      between(absensiGuru.waktuScan, startOfDayWIB, endOfDayWIB),
    ];
    if (enforcedCabang) {
      guruConditions.push(eq(guru.idCabang, enforcedCabang));
    }

    const [santriRows, guruRows] = await Promise.all([
      db
        .select({
          id: absensi.id,
          namaLengkap: santri.namaLengkap,
          nomorInduk: santri.nomorInduk,
          halaqoh: halaqoh.namaHalaqoh,
          jenisAbsen: absensi.jenisAbsen,
          statusKehadiran: absensi.statusKehadiran,
          metodeScan: absensi.metodeScan,
          waktuScan: absensi.waktuScan,
        })
        .from(absensi)
        .innerJoin(santri, eq(absensi.idSantri, santri.id))
        .leftJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id))
        .where(and(...santriConditions))
        .orderBy(desc(absensi.waktuScan)),
      db
        .select({
          id: absensiGuru.id,
          namaLengkap: guru.namaLengkap,
          nomorInduk: guru.nip,
          jenisAbsen: absensiGuru.jenisAbsen,
          statusKehadiran: absensiGuru.statusKehadiran,
          metodeScan: absensiGuru.metodeScan,
          waktuScan: absensiGuru.waktuScan,
        })
        .from(absensiGuru)
        .innerJoin(guru, eq(absensiGuru.idGuru, guru.id))
        .where(and(...guruConditions))
        .orderBy(desc(absensiGuru.waktuScan)),
    ]);

    const items: RiwayatScanAbsenItem[] = [
      ...santriRows.map((row) => ({
        id: row.id,
        namaLengkap: row.namaLengkap,
        nomorInduk: row.nomorInduk || "-",
        kategori: "Santri" as const,
        halaqoh: row.halaqoh || "-",
        jenisAbsen: (row.jenisAbsen === "pulang" ? "pulang" : "masuk") as "masuk" | "pulang",
        statusKehadiran: row.statusKehadiran,
        metodeScan: row.metodeScan,
        waktu: formatTimeID(row.waktuScan),
        waktuMs: new Date(row.waktuScan).getTime(),
      })),
      ...guruRows.map((row) => ({
        id: row.id,
        namaLengkap: row.namaLengkap,
        nomorInduk: row.nomorInduk || "-",
        kategori: "Guru" as const,
        halaqoh: "Guru / Pengurus",
        jenisAbsen: (row.jenisAbsen === "pulang" ? "pulang" : "masuk") as "masuk" | "pulang",
        statusKehadiran: row.statusKehadiran,
        metodeScan: row.metodeScan,
        waktu: formatTimeID(row.waktuScan),
        waktuMs: new Date(row.waktuScan).getTime(),
      })),
    ].sort((a, b) => b.waktuMs - a.waktuMs);

    return {
      success: true,
      tanggalLabel: formatDateID(now),
      items,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memuat riwayat scan";
    return {
      success: false,
      tanggalLabel: formatDateID(new Date()),
      items: [],
      message,
    };
  }
}



