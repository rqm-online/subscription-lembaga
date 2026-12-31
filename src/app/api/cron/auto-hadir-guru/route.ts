import { NextResponse } from "next/server";
import { db } from "@/db";
import { guru, absensiGuru } from "@/db/schema";
import { eq, and, gte, lte, inArray } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { verifyCronSecret } from "@/lib/auth-guard";
import { getWibDateParts, getWibDayBounds } from "@/lib/date";
import { loadHolidayContext, getHolidayReasonAtInstant, type HolidayContext } from "@/lib/libur";
import { getActiveLicensedTenants } from "@/lib/tenant";

export const maxDuration = 60;

export async function GET(request: Request) {
  const authError = verifyCronSecret(request);
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const jenis = searchParams.get('jenis'); // 'masuk' or 'pulang'

  if (jenis !== 'masuk' && jenis !== 'pulang') {
    return NextResponse.json({ success: false, message: "Parameter 'jenis' harus berupa 'masuk' atau 'pulang'" }, { status: 400 });
  }

  try {
    const now = new Date();
    const wibToday = getWibDateParts(now);
    const targetDateString = wibToday.isoDateString;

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

    // 3. Ambil guru aktif dengan NIP 8888 dan 9999 di lembaga aktif yang tidak libur
    const targetNips = ["8888", "9999"];
    const rawGurus = await db
      .select()
      .from(guru)
      .where(and(inArray(guru.nip, targetNips), eq(guru.statusAktif, true)));

    const targetGurus = rawGurus.filter((g) => {
      if (!g.idCabang || !activeTenantIds.has(g.idCabang)) return false;
      const ctx = holidayCtxByTenant.get(g.idCabang);
      if (ctx && getHolidayReasonAtInstant(ctx, now, { isGuru: true })) return false;
      return true;
    });

    if (targetGurus.length === 0) {
      return NextResponse.json({
        success: true,
        message: "Tidak ada guru target (NIP 8888/9999) pada hari aktif hari ini.",
      });
    }

    // 4. Set waktu scan (10:00 WIB untuk masuk, 22:30 WIB untuk pulang)
    const jam = jenis === 'pulang' ? 22 : 10;
    const menit = jenis === 'pulang' ? 30 : 0;

    const timeString = `${targetDateString}T${String(jam).padStart(2, '0')}:${String(menit).padStart(2, '0')}:00+07:00`;
    const waktuScan = new Date(timeString);

    // Waktu awal hari WIB untuk cek duplikat (idempotency check) dalam 1 bulk query
    const { start: startOfDayWib, end: endOfDayWib } = getWibDayBounds(targetDateString);
    const guruIds = targetGurus.map((g) => g.id);

    const existingRecords = await db
      .select({ idGuru: absensiGuru.idGuru })
      .from(absensiGuru)
      .where(
        and(
          inArray(absensiGuru.idGuru, guruIds),
          eq(absensiGuru.jenisAbsen, jenis),
          gte(absensiGuru.waktuScan, startOfDayWib),
          lte(absensiGuru.waktuScan, endOfDayWib),
          eq(absensiGuru.isArchived, 0)
        )
      );

    const existingGuruSet = new Set(existingRecords.map((r) => r.idGuru));

    const toInsert = targetGurus
      .filter((g) => !existingGuruSet.has(g.id))
      .map((g) => ({
        id: uuidv4(),
        idGuru: g.id,
        waktuScan,
        metodeScan: 'sistem',
        statusKehadiran: 'hadir',
        jenisAbsen: jenis,
        isArchived: 0,
      }));

    if (toInsert.length > 0) {
      await db.insert(absensiGuru).values(toInsert);
    }

    return NextResponse.json({
      success: true,
      message: `Auto-Hadir ${jenis} berhasil dieksekusi. Disisipkan ${toInsert.length} record untuk NIP: 8888, 9999.`
    });

  } catch (error: unknown) {
    console.error("[Cron Auto Hadir Guru] Error:", error);
    const message = error instanceof Error ? error.message : "Terjadi kesalahan internal.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
