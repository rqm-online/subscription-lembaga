import { NextResponse } from "next/server";
import { db } from "@/db";
import { santri, absensi, halaqoh, perizinanSantri, logPesanManual } from "@/db/schema";
import { eq, and, gte, lt, lte } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { sendTemplatedMessage } from "@/lib/fonnte";
import { verifyCronSecret } from "@/lib/auth-guard";
import { getWibDateParts, getWibDayBounds, formatDateID, formatTimeID } from "@/lib/date";
import { loadHolidayContext, getHolidayReasonAtInstant, type HolidayContext } from "@/lib/libur";
import { getActiveLicensedTenants } from "@/lib/tenant";

export const maxDuration = 60;

export async function GET(request: Request) {
  const authError = verifyCronSecret(request);
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const idSesi = searchParams.get("idSesi");

  try {
    const now = new Date();
    const wibToday = getWibDateParts(now);
    const wibDateString = wibToday.isoDateString;

    const activeTenants = await getActiveLicensedTenants(now);
    if (activeTenants.length === 0) {
      return NextResponse.json({
        success: true,
        message: "Tidak ada lembaga aktif dengan lisensi valid.",
        data: { jumlahDikirim: 0 },
      });
    }

    const activeTenantIds = new Set(activeTenants.map((t) => t.id));
    const holidayCtxByTenant = new Map<string, HolidayContext>();
    await Promise.all(
      activeTenants.map(async (t) => {
        holidayCtxByTenant.set(t.id, await loadHolidayContext(t.id));
      })
    );

    const { start: startOfDayWIB, end: endOfDayWIB } = getWibDayBounds(wibDateString);
    const timeStr = formatTimeID(now);
    const formattedDateStr = formatDateID(now);

    const conditions = [eq(santri.statusSantri, "aktif")];
    if (idSesi) {
      conditions.push(eq(santri.idSesiAbsensi, idSesi));
    }

    const [daftarSantriAll, absenToday, izinToday, logToday] = await Promise.all([
      db
        .select({
          id: santri.id,
          idCabang: santri.idCabang,
          namaLengkap: santri.namaLengkap,
          nomorInduk: santri.nomorInduk,
          kontakOrtu: santri.kontakOrtu,
          idHalaqoh: santri.idHalaqoh,
          halaqoh: halaqoh.namaHalaqoh,
        })
        .from(santri)
        .leftJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id))
        .where(and(...conditions)),
      db
        .select({ idSantri: absensi.idSantri })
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
      db
        .select()
        .from(logPesanManual)
        .where(and(eq(logPesanManual.tanggal, wibDateString), eq(logPesanManual.jenis, "belum_hadir"))),
    ]);

    const absenSet = new Set(absenToday.map((a) => a.idSantri));
    const izinSet = new Set(izinToday.map((i) => i.idSantri));
    const logMap = new Map(logToday.map((l) => [l.idSantri, l]));

    // Filter santri who need reminder (per lembaga aktif & exclude libur)
    const toProcess = daftarSantriAll.filter((s) => {
      if (!s.idCabang || !activeTenantIds.has(s.idCabang)) return false;
      if (!s.kontakOrtu) return false;
      const ctx = holidayCtxByTenant.get(s.idCabang);
      if (ctx && getHolidayReasonAtInstant(ctx, now, { idHalaqoh: s.idHalaqoh, isGuru: false })) {
        return false;
      }
      if (absenSet.has(s.id)) return false;
      if (izinSet.has(s.id)) return false;

      const existingLog = logMap.get(s.id);
      if (existingLog && existingLog.status !== "gagal" && existingLog.status !== "failed" && existingLog.status !== "disconnect") {
        return false;
      }
      return true;
    });

    let jumlahDikirim = 0;
    const chunkSize = 5; // Send 5 messages concurrently

    for (let i = 0; i < toProcess.length; i += chunkSize) {
      const chunk = toProcess.slice(i, i + chunkSize);
      
      await Promise.all(chunk.map(async (s) => {
        const payload = {
          namaSantri: s.namaLengkap,
          waktu: timeStr,
          tanggal: formattedDateStr,
          halaqah: s.halaqoh || "-",
          nis: s.nomorInduk || "-",
          idCabang: s.idCabang,
        };

        const result = await sendTemplatedMessage(s.kontakOrtu, "reminder_absen", payload);
        const fonnteId = result.fonnteId ?? null;
        const existingLog = logMap.get(s.id);

        if (result && result.success) {
          if (existingLog) {
            await db.update(logPesanManual).set({ fonnteId, status: "terkirim", updatedAt: now }).where(eq(logPesanManual.id, existingLog.id));
          } else {
            await db.insert(logPesanManual).values({
              id: uuidv4(), idSantri: s.id, fonnteId, jenis: "belum_hadir", tanggal: wibDateString, status: "terkirim", createdAt: now, updatedAt: now
            });
          }
          jumlahDikirim++;
        } else {
          if (existingLog) {
            await db.update(logPesanManual).set({ status: "gagal", updatedAt: now }).where(eq(logPesanManual.id, existingLog.id));
          } else {
            await db.insert(logPesanManual).values({
              id: uuidv4(), idSantri: s.id, jenis: "belum_hadir", tanggal: wibDateString, status: "gagal", createdAt: now, updatedAt: now
            });
          }
        }
      }));
    }

    return NextResponse.json({ success: true, message: "Auto reminder diproses.", data: { jumlahDikirim } });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Terjadi kesalahan internal.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
