import { NextResponse } from "next/server";
import { db } from "@/db";
import { santri, absensi, perizinanSantri, templatePesan, riwayatPoinSantri, logPesanOtomatis } from "@/db/schema";
import { eq, and, gte, lte, sql } from "drizzle-orm";
import { sendFonnteMessage } from "@/lib/fonnte";
import { verifyCronSecret } from "@/lib/auth-guard";
import { getWibDateParts, getWibMonthBounds } from "@/lib/date";
import { chunkArray, runInChunks, DB_BATCH_INSERT_SIZE, WA_CONCURRENCY } from "@/lib/batch";
import { getActiveLicensedTenants } from "@/lib/tenant";
import { v4 as uuidv4 } from "uuid";

export const maxDuration = 60;

export async function GET(request: Request) {
  const authError = verifyCronSecret(request);
  if (authError) return authError;

  try {
    const now = new Date();
    const wibNow = getWibDateParts(now);
    const { start: startWIB, end: endWIB } = getWibMonthBounds(wibNow.month, wibNow.year);
    const monthLogDate = `${wibNow.year}-${String(wibNow.month).padStart(2, '0')}-01`;

    const activeTenants = await getActiveLicensedTenants(now);
    if (activeTenants.length === 0) {
      return NextResponse.json({
        success: true,
        message: "Tidak ada lembaga aktif dengan lisensi valid.",
        data: { jumlahDikirim: 0 },
      });
    }
    const activeTenantIds = new Set(activeTenants.map((t) => t.id));

    // Ambil seluruh template pesan rapor aktif per lembaga
    const templates = await db
      .select()
      .from(templatePesan)
      .where(and(eq(templatePesan.jenisPesan, "rapor_bulanan"), eq(templatePesan.isAktif, true)));

    const templateByCabang = new Map<string, string>();
    for (const tmpl of templates) {
      if (tmpl.idCabang && activeTenantIds.has(tmpl.idCabang) && !templateByCabang.has(tmpl.idCabang)) {
        templateByCabang.set(tmpl.idCabang, tmpl.isiPesan);
      }
    }

    if (templateByCabang.size === 0) {
      return NextResponse.json({
        success: false,
        message: "Template rapor_bulanan tidak ditemukan atau tidak aktif pada lembaga mana pun.",
      });
    }

    // Bulk query seluruh data bulan ini sekaligus (menggantikan N+1 per santri)
    const [daftarSantri, sentLogs, absensiGrouped, izinRecords, poinGrouped] = await Promise.all([
      db.select({
        id: santri.id,
        idCabang: santri.idCabang,
        namaLengkap: santri.namaLengkap,
        kontakOrtu: santri.kontakOrtu,
      }).from(santri).where(eq(santri.statusSantri, 'aktif')),
      db.select({ idSantri: logPesanOtomatis.idSantri })
        .from(logPesanOtomatis)
        .where(and(
          eq(logPesanOtomatis.jenisPesan, 'rapor_bulanan'),
          eq(logPesanOtomatis.tanggal, monthLogDate)
        )),
      db.select({
        idSantri: absensi.idSantri,
        statusKehadiran: absensi.statusKehadiran,
        cnt: sql<number>`count(*)`,
      })
        .from(absensi)
        .where(
          and(
            eq(absensi.jenisAbsen, 'masuk'),
            eq(absensi.isArchived, 0),
            gte(absensi.waktuScan, startWIB),
            lte(absensi.waktuScan, endWIB)
          )
        )
        .groupBy(absensi.idSantri, absensi.statusKehadiran),
      db.select({
        idSantri: perizinanSantri.idSantri,
        kategori: perizinanSantri.kategori,
        tanggalMulai: perizinanSantri.tanggalMulai,
        tanggalSelesai: perizinanSantri.tanggalSelesai,
      })
        .from(perizinanSantri)
        .where(
          and(
            gte(perizinanSantri.tanggalSelesai, startWIB),
            lte(perizinanSantri.tanggalMulai, endWIB)
          )
        ),
      db.select({
        idSantri: riwayatPoinSantri.idSantri,
        jenis: riwayatPoinSantri.jenis,
        total: sql<number>`COALESCE(SUM(${riwayatPoinSantri.nilaiPoin}), 0)`,
      })
        .from(riwayatPoinSantri)
        .where(
          and(
            gte(riwayatPoinSantri.waktuDitambahkan, startWIB),
            lte(riwayatPoinSantri.waktuDitambahkan, endWIB)
          )
        )
        .groupBy(riwayatPoinSantri.idSantri, riwayatPoinSantri.jenis),
    ]);

    const sentSet = new Set(sentLogs.map((l) => l.idSantri));

    const hadirMap = new Map<string, number>();
    const alpaMap = new Map<string, number>();
    for (const row of absensiGrouped) {
      const countVal = Number(row.cnt) || 0;
      if (row.statusKehadiran === 'alpa') {
        alpaMap.set(row.idSantri, (alpaMap.get(row.idSantri) || 0) + countVal);
      } else {
        hadirMap.set(row.idSantri, (hadirMap.get(row.idSantri) || 0) + countVal);
      }
    }

    const izinMap = new Map<string, number>();
    const sakitMap = new Map<string, number>();
    for (const iz of izinRecords) {
      const start = iz.tanggalMulai < startWIB ? startWIB : iz.tanggalMulai;
      const end = iz.tanggalSelesai > endWIB ? endWIB : iz.tanggalSelesai;
      const startYmd = getWibDateParts(start).isoDateString;
      const endYmd = getWibDateParts(end).isoDateString;
      const startDayMs = new Date(`${startYmd}T12:00:00Z`).getTime();
      const endDayMs = new Date(`${endYmd}T12:00:00Z`).getTime();
      const diffDays = Math.max(1, Math.floor((endDayMs - startDayMs) / (1000 * 60 * 60 * 24)) + 1);

      if (iz.kategori.toLowerCase() === 'sakit') {
        sakitMap.set(iz.idSantri, (sakitMap.get(iz.idSantri) || 0) + diffDays);
      } else {
        izinMap.set(iz.idSantri, (izinMap.get(iz.idSantri) || 0) + diffDays);
      }
    }

    const poinMap = new Map<string, number>();
    for (const p of poinGrouped) {
      const delta = p.jenis === 'reward' ? Number(p.total) || 0 : -(Number(p.total) || 0);
      poinMap.set(p.idSantri, (poinMap.get(p.idSantri) || 0) + delta);
    }

    const toProcess = daftarSantri.filter(
      (s) => Boolean(s.kontakOrtu) && Boolean(s.idCabang && templateByCabang.has(s.idCabang)) && !sentSet.has(s.id)
    );

    const results = await runInChunks(toProcess, WA_CONCURRENCY, async (s) => {
      const totalHadir = hadirMap.get(s.id) || 0;
      const totalAlpa = alpaMap.get(s.id) || 0;
      const totalIzin = izinMap.get(s.id) || 0;
      const totalSakit = sakitMap.get(s.id) || 0;
      const totalPoin = poinMap.get(s.id) || 0;

      const templateStr = s.idCabang ? templateByCabang.get(s.idCabang) || "" : "";
      const msg = templateStr
        .replace(/\[NAMA_SANTRI\]/g, s.namaLengkap)
        .replace(/\[TOTAL_HADIR\]/g, totalHadir.toString())
        .replace(/\[TOTAL_SAKIT\]/g, totalSakit.toString())
        .replace(/\[TOTAL_IZIN\]/g, totalIzin.toString())
        .replace(/\[TOTAL_ALPA\]/g, totalAlpa.toString())
        .replace(/\[TOTAL_POIN\]/g, totalPoin.toString());

      const res = await sendFonnteMessage(s.kontakOrtu, msg, s.idCabang);
      return {
        idSantri: s.id,
        success: Boolean(res?.success),
      };
    });

    const logsToInsert = results
      .filter((r) => r.success)
      .map((r) => ({
        id: uuidv4(),
        idSantri: r.idSantri,
        jenisPesan: 'rapor_bulanan',
        tanggal: monthLogDate,
        createdAt: now,
      }));

    for (const batch of chunkArray(logsToInsert, DB_BATCH_INSERT_SIZE)) {
      await db.insert(logPesanOtomatis).values(batch);
    }

    return NextResponse.json({
      success: true,
      message: `Rapor bulanan berhasil diproses.`,
      data: { jumlahDikirim: logsToInsert.length }
    });

  } catch (error: unknown) {
    console.error("[CRON RAPOR BULANAN ERROR]", error);
    const message = error instanceof Error ? error.message : "Terjadi kesalahan internal.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
