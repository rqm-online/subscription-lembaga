import { NextResponse } from "next/server";
import { db } from "@/db";
import { santri, absensi, perizinanSantri, absensiGuru, guru } from "@/db/schema";
import { eq, and, gte, lt, lte } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { verifyCronSecret } from "@/lib/auth-guard";
import { getWibDateParts, addWibDays, getWibDayBounds } from "@/lib/date";
import { chunkArray, DB_BATCH_INSERT_SIZE } from "@/lib/batch";
import { loadHolidayContext, getHolidayReasonForDate, type HolidayContext } from "@/lib/libur";
import { getActiveLicensedTenants } from "@/lib/tenant";

export const maxDuration = 60;

export async function GET(request: Request) {
  const authError = verifyCronSecret(request);
  if (authError) return authError;

  try {
    // 1. Dapatkan waktu H-1 di WIB (kemarin) tanpa double-shift
    const now = new Date();
    const wibToday = getWibDateParts(now);
    const targetDateString = addWibDays(wibToday.isoDateString, -1);

    // 2. Muat seluruh lembaga aktif & berlisensi valid + konteks libur masing-masing
    const activeTenants = await getActiveLicensedTenants(now);
    if (activeTenants.length === 0) {
      return NextResponse.json({
        success: true,
        message: "Tidak ada lembaga aktif dengan lisensi valid.",
      });
    }

    const activeTenantIds = new Set(activeTenants.map((t) => t.id));
    const holidayCtxByTenant = new Map<string, HolidayContext>();
    await Promise.all(
      activeTenants.map(async (t) => {
        holidayCtxByTenant.set(t.id, await loadHolidayContext(t.id));
      })
    );

    // Boundary waktu untuk H-1 (WIB)
    const { start: startOfDayWIB, end: endOfDayWIB } = getWibDayBounds(targetDateString);

    // -------------------------------------------------------------
    // Auto-Pulang Guru (Untuk H-1) — per lembaga & skip jika guru libur
    // -------------------------------------------------------------
    const [daftarGuru, guruAbsen] = await Promise.all([
      db.select().from(guru).where(eq(guru.statusAktif, true)),
      db
        .select({ idGuru: absensiGuru.idGuru, jenisAbsen: absensiGuru.jenisAbsen })
        .from(absensiGuru)
        .where(
          and(
            eq(absensiGuru.isArchived, 0),
            gte(absensiGuru.waktuScan, startOfDayWIB),
            lt(absensiGuru.waktuScan, endOfDayWIB)
          )
        ),
    ]);

    const guruMasukSet = new Set(guruAbsen.filter((a) => a.jenisAbsen === "masuk").map((a) => a.idGuru));
    const guruPulangSet = new Set(guruAbsen.filter((a) => a.jenisAbsen === "pulang").map((a) => a.idGuru));

    const guruToPulang = daftarGuru.filter((g) => {
      if (!g.idCabang || !activeTenantIds.has(g.idCabang)) return false;
      const ctx = holidayCtxByTenant.get(g.idCabang);
      if (ctx && getHolidayReasonForDate(ctx, targetDateString, { isGuru: true })) return false;
      return guruMasukSet.has(g.id) && !guruPulangSet.has(g.id);
    });

    if (guruToPulang.length > 0) {
      const insertData = guruToPulang.map((g) => ({
        id: uuidv4(),
        idGuru: g.id,
        waktuScan: new Date(`${targetDateString}T23:59:00.000+07:00`),
        metodeScan: "sistem (otomatis)",
        statusKehadiran: "pulang",
        jenisAbsen: "pulang" as const,
      }));
      for (const batch of chunkArray(insertData, DB_BATCH_INSERT_SIZE)) {
        await db.insert(absensiGuru).values(batch);
      }
    }
    const jumlahGuruPulang = guruToPulang.length;

    // -------------------------------------------------------------
    // Auto-Alpa Santri (Untuk H-1) — per lembaga & skip global/halaqoh libur
    // -------------------------------------------------------------
    let jumlahLiburParsial = 0;

    const [daftarSantriAll, absenToday, izinToday] = await Promise.all([
      db.select().from(santri).where(eq(santri.statusSantri, "aktif")),
      db
        .select({ idSantri: absensi.idSantri, statusKehadiran: absensi.statusKehadiran })
        .from(absensi)
        .where(
          and(
            eq(absensi.isArchived, 0),
            eq(absensi.jenisAbsen, "masuk"),
            gte(absensi.waktuScan, startOfDayWIB),
            lt(absensi.waktuScan, endOfDayWIB)
          )
        ),
      db
        .select({ idSantri: perizinanSantri.idSantri })
        .from(perizinanSantri)
        .where(
          and(
            gte(perizinanSantri.tanggalSelesai, startOfDayWIB),
            lte(perizinanSantri.tanggalMulai, endOfDayWIB)
          )
        ),
    ]);

    const daftarSantri = daftarSantriAll.filter(
      (s) => s.idCabang && activeTenantIds.has(s.idCabang)
    );
    const totalSantri = daftarSantri.length;

    const absenMasukSet = new Set(
      absenToday.filter((a) => a.statusKehadiran !== "alpa").map((a) => a.idSantri)
    );
    const sudahAlpaSet = new Set(
      absenToday.filter((a) => a.statusKehadiran === "alpa").map((a) => a.idSantri)
    );
    const izinSet = new Set(izinToday.map((i) => i.idSantri));

    const toInsert = daftarSantri.filter((s) => {
      const ctx = s.idCabang ? holidayCtxByTenant.get(s.idCabang) : undefined;
      if (ctx && getHolidayReasonForDate(ctx, targetDateString, { idHalaqoh: s.idHalaqoh, isGuru: false })) {
        jumlahLiburParsial++;
        return false;
      }
      return !absenMasukSet.has(s.id) && !izinSet.has(s.id) && !sudahAlpaSet.has(s.id);
    });

    if (toInsert.length > 0) {
      const insertData = toInsert.map((s) => ({
        id: uuidv4(),
        idSantri: s.id,
        waktuScan: new Date(`${targetDateString}T23:59:00.000+07:00`),
        metodeScan: "sistem",
        statusKehadiran: "alpa",
        jenisAbsen: "masuk" as const,
      }));
      for (const batch of chunkArray(insertData, DB_BATCH_INSERT_SIZE)) {
        await db.insert(absensi).values(batch);
      }
    }
    const jumlahAlpa = toInsert.length;

    return NextResponse.json({
      success: true,
      message: `Pencatatan Auto-Alpa berhasil dieksekusi untuk H-1 (${targetDateString}) pada ${activeTenants.length} lembaga aktif.`,
      data: {
        totalSantri,
        jumlahDiberiAlpa: jumlahAlpa,
        jumlahDilewatiLibur: jumlahLiburParsial,
        jumlahGuruPulang,
        lembagaAktif: activeTenants.length,
      },
    });

  } catch (error) {
    console.error("Auto-Alpa Error:", error);
    return NextResponse.json({ success: false, message: "Terjadi kesalahan internal." }, { status: 500 });
  }
}
