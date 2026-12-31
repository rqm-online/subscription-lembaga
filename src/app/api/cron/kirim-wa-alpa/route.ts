import { NextResponse } from "next/server";
import { db } from "@/db";
import { pengaturanAbsensiGlobal, pengaturanHumas, absensi, santri, halaqoh, logPesanOtomatis } from "@/db/schema";
import { eq, and, gte, lt, inArray } from "drizzle-orm";
import { sendTemplatedMessage } from "@/lib/fonnte";
import { v4 as uuidv4 } from "uuid";
import { verifyCronSecret } from "@/lib/auth-guard";
import { getWibDateParts, addWibDays, getWibDayBounds, formatDateID, formatTimeID } from "@/lib/date";
import { chunkArray, runInChunks, DB_BATCH_INSERT_SIZE, DB_IN_CLAUSE_SIZE, WA_CONCURRENCY } from "@/lib/batch";
import { loadHolidayContext, getHolidayReasonForDate, type HolidayContext } from "@/lib/libur";
import { getActiveLicensedTenants } from "@/lib/tenant";

export const maxDuration = 60;

export async function GET(request: Request) {
  const authError = verifyCronSecret(request);
  if (authError) return authError;

  try {
    const now = new Date();
    const wibNow = getWibDateParts(now);
    const currentHour = String(wibNow.hour).padStart(2, "0");
    const targetDateString = addWibDays(wibNow.isoDateString, -1);

    const activeTenants = await getActiveLicensedTenants(now);
    if (activeTenants.length === 0) {
      return NextResponse.json({
        success: true,
        message: "Tidak ada lembaga aktif dengan lisensi valid.",
      });
    }

    const activeTenantIds = new Set(activeTenants.map((t) => t.id));
    const [humasRows, globalRows] = await Promise.all([
      db.select().from(pengaturanHumas),
      db.select().from(pengaturanAbsensiGlobal),
    ]);

    const humasByTenant = new Map<string, typeof humasRows[number]>();
    for (const row of humasRows) {
      if (row.idCabang) humasByTenant.set(row.idCabang, row);
    }

    const globalByTenant = new Map<string, typeof globalRows[number]>();
    for (const row of globalRows) {
      if (row.idCabang) globalByTenant.set(row.idCabang, row);
    }

    const holidayCtxByTenant = new Map<string, HolidayContext>();
    await Promise.all(
      activeTenants.map(async (t) => {
        holidayCtxByTenant.set(t.id, await loadHolidayContext(t.id));
      })
    );

    const eligibleTenants = new Set<string>();
    for (const tenantId of activeTenantIds) {
      const humas = humasByTenant.get(tenantId);
      const globalSetting = globalByTenant.get(tenantId);
      if (!humas || !humas.isAktif) continue;
      if (!globalSetting || !globalSetting.isAutoAlpaAktif) continue;
      const targetTime = humas.waktuKirimWaAlpa || "05:00";
      const targetHour = targetTime.split(":")[0];
      if (currentHour !== targetHour) continue;
      const ctx = holidayCtxByTenant.get(tenantId);
      if (ctx && getHolidayReasonForDate(ctx, targetDateString, { isGuru: false })) continue;
      eligibleTenants.add(tenantId);
    }

    if (eligibleTenants.size === 0) {
      return NextResponse.json({
        success: true,
        message: `Tidak ada lembaga yang memenuhi jadwal/aturan kirim WA Alpa pada jam ${currentHour} WIB.`,
      });
    }

    const { start: startOfDayWIB, end: endOfDayWIB } = getWibDayBounds(targetDateString);

    // 5. Bulk fetch semua record ALPA H-1 + log yang sudah terkirim
    const [alpaRecords, sentLogs] = await Promise.all([
      db.select({
        idSantri: absensi.idSantri,
        waktuScan: absensi.waktuScan
      })
      .from(absensi)
      .where(
        and(
          eq(absensi.statusKehadiran, 'alpa'),
          eq(absensi.isArchived, 0),
          gte(absensi.waktuScan, startOfDayWIB),
          lt(absensi.waktuScan, endOfDayWIB)
        )
      ),
      db.select({ idSantri: logPesanOtomatis.idSantri })
        .from(logPesanOtomatis)
        .where(
          and(
            eq(logPesanOtomatis.tanggal, targetDateString),
            eq(logPesanOtomatis.jenisPesan, 'alpa_ortu')
          )
        ),
    ]);

    const sentSet = new Set(sentLogs.map((l) => l.idSantri));
    const alpaBySantri = new Map<string, Date>();
    for (const r of alpaRecords) {
      if (!sentSet.has(r.idSantri) && !alpaBySantri.has(r.idSantri)) {
        alpaBySantri.set(r.idSantri, r.waktuScan);
      }
    }

    const pendingSantriIds = Array.from(alpaBySantri.keys());
    if (pendingSantriIds.length === 0) {
      return NextResponse.json({
        success: true,
        message: `Berhasil mengirim 0 pesan WA Alpa untuk tanggal ${targetDateString}.`,
      });
    }

    // 6. Bulk fetch data santri & halaqoh (menghindari N+1 di dalam loop)
    const santriMap = new Map<string, {
      id: string;
      idCabang: string | null;
      namaLengkap: string;
      nomorInduk: string | null;
      kontakOrtu: string;
      idHalaqoh: string | null;
    }>();

    for (const idChunk of chunkArray(pendingSantriIds, DB_IN_CLAUSE_SIZE)) {
      const rows = await db
        .select({
          id: santri.id,
          idCabang: santri.idCabang,
          namaLengkap: santri.namaLengkap,
          nomorInduk: santri.nomorInduk,
          kontakOrtu: santri.kontakOrtu,
          idHalaqoh: santri.idHalaqoh,
        })
        .from(santri)
        .where(inArray(santri.id, idChunk));
      for (const row of rows) {
        santriMap.set(row.id, row);
      }
    }

    const allHalaqoh = await db.select({ id: halaqoh.id, namaHalaqoh: halaqoh.namaHalaqoh }).from(halaqoh);
    const halaqohMap = new Map(allHalaqoh.map((h) => [h.id, h.namaHalaqoh]));

    const items = pendingSantriIds
      .map((id) => ({ santri: santriMap.get(id), waktuScan: alpaBySantri.get(id)! }))
      .filter((item): item is { santri: NonNullable<typeof item.santri>; waktuScan: Date } => {
        if (!item.santri || !item.santri.idCabang) return false;
        if (!eligibleTenants.has(item.santri.idCabang)) return false;
        const ctx = holidayCtxByTenant.get(item.santri.idCabang);
        return !(ctx && getHolidayReasonForDate(ctx, targetDateString, {
          idHalaqoh: item.santri.idHalaqoh,
          isGuru: false,
        }));
      });

    // 7. Kirim WA secara chunked parallel (maks 5 concurrent)
    const results = await runInChunks(items, WA_CONCURRENCY, async ({ santri: s, waktuScan }) => {
      const payload = {
        namaSantri: s.namaLengkap,
        nis: s.nomorInduk || "-",
        waktu: formatTimeID(waktuScan),
        tanggal: formatDateID(waktuScan),
        halaqah: (s.idHalaqoh && halaqohMap.get(s.idHalaqoh)) || "Belum Ada Halaqoh",
        keterangan: "Tanpa Keterangan (Alpa)",
        idCabang: s.idCabang,
      };

      const humas = s.idCabang ? humasByTenant.get(s.idCabang) : undefined;
      const ortuRes = s.kontakOrtu
        ? await sendTemplatedMessage(s.kontakOrtu, "alpa_ortu", payload)
        : null;
      const adminRes = humas?.nomorAdmin
        ? await sendTemplatedMessage(humas.nomorAdmin, "alpa_admin", payload)
        : null;

      return {
        idSantri: s.id,
        delivered: Boolean(ortuRes?.success || adminRes?.success),
      };
    });

    const logsToInsert = results
      .filter((r) => r.delivered)
      .map((r) => ({
        id: uuidv4(),
        idSantri: r.idSantri,
        jenisPesan: 'alpa_ortu',
        tanggal: targetDateString,
        createdAt: now
      }));

    for (const batch of chunkArray(logsToInsert, DB_BATCH_INSERT_SIZE)) {
      await db.insert(logPesanOtomatis).values(batch);
    }

    return NextResponse.json({
      success: true,
      message: `Berhasil mengirim ${logsToInsert.length} pesan WA Alpa untuk tanggal ${targetDateString}.`,
    });

  } catch (error: unknown) {
    console.error("Kirim WA Alpa Error:", error);
    return NextResponse.json({ success: false, message: "Terjadi kesalahan internal." }, { status: 500 });
  }
}
