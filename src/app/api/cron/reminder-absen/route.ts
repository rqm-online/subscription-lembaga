import { NextResponse } from "next/server";
import { db } from "@/db";
import { santri, absensi, halaqoh, sesiAbsensi, pengaturanHumas, logReminder, perizinanSantri } from "@/db/schema";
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
  
  try {
    const now = new Date();
    const wibNow = getWibDateParts(now);
    const wibDateString = wibNow.isoDateString;
    const currentHHmm = wibNow.hhmm;
    
    const { start: startOfDayWIB, end: endOfDayWIB } = getWibDayBounds(wibDateString);

    const activeTenants = await getActiveLicensedTenants(now);
    if (activeTenants.length === 0) {
      return NextResponse.json({
        success: true,
        message: "Tidak ada lembaga aktif dengan lisensi valid.",
        data: { jumlahDikirim: 0 },
      });
    }

    const activeTenantIds = new Set(activeTenants.map((t) => t.id));
    const [humasRows, daftarSantriAll, daftarSesi, absenToday, izinToday, logToday] = await Promise.all([
      db.select().from(pengaturanHumas),
      db
        .select({
          id: santri.id,
          idCabang: santri.idCabang,
          namaLengkap: santri.namaLengkap,
          nomorInduk: santri.nomorInduk,
          idSesiAbsensi: santri.idSesiAbsensi,
          idHalaqoh: santri.idHalaqoh,
          halaqoh: halaqoh.namaHalaqoh,
        })
        .from(santri)
        .leftJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id))
        .where(eq(santri.statusSantri, "aktif")),
      db.select().from(sesiAbsensi),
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
      db.select({ idSantri: logReminder.idSantri }).from(logReminder).where(eq(logReminder.tanggal, wibDateString)),
    ]);

    const humasByTenant = new Map<string, typeof humasRows[number]>();
    for (const h of humasRows) {
      if (h.idCabang) humasByTenant.set(h.idCabang, h);
    }

    const holidayCtxByTenant = new Map<string, HolidayContext>();
    await Promise.all(
      activeTenants.map(async (t) => {
        holidayCtxByTenant.set(t.id, await loadHolidayContext(t.id));
      })
    );

    const sesiMap = new Map(daftarSesi.map((s) => [s.id, s]));
    const absenSet = new Set(absenToday.map((a) => a.idSantri));
    const izinSet = new Set(izinToday.map((i) => i.idSantri));
    const logSet = new Set(logToday.map((l) => l.idSantri));

    const toProcess = daftarSantriAll.filter((s) => {
      if (!s.idCabang || !activeTenantIds.has(s.idCabang)) return false;
      const humas = humasByTenant.get(s.idCabang);
      if (!humas || !humas.isAktif || !humas.isReminderAktif || !humas.nomorReminder) return false;
      if (!s.idSesiAbsensi) return false;
      const ctx = holidayCtxByTenant.get(s.idCabang);
      if (ctx && getHolidayReasonAtInstant(ctx, now, { idHalaqoh: s.idHalaqoh, isGuru: false })) return false;
      const sesi = sesiMap.get(s.idSesiAbsensi);
      if (!sesi) return false;

      const sesiMulaiDate = new Date(`${wibDateString}T${sesi.waktuMulaiMasuk}:00.000+07:00`);
      const reminderTime = new Date(sesiMulaiDate.getTime() + 60 * 60 * 1000);
      
      if (now < reminderTime) return false;
      if (currentHHmm >= sesi.waktuTutup) return false;
      if (absenSet.has(s.id)) return false;
      if (izinSet.has(s.id)) return false;
      if (logSet.has(s.id)) return false;

      return true;
    });

    let jumlahDikirim = 0;
    const chunkSize = 5;

    for (let i = 0; i < toProcess.length; i += chunkSize) {
      const chunk = toProcess.slice(i, i + chunkSize);
      
      await Promise.all(chunk.map(async (s) => {
        const humas = s.idCabang ? humasByTenant.get(s.idCabang) : undefined;
        if (!humas?.nomorReminder) return;

        const payload = {
          namaSantri: s.namaLengkap,
          nis: s.nomorInduk || "-",
          waktu: formatTimeID(now),
          tanggal: formatDateID(now),
          halaqah: s.halaqoh || "Belum Ada Halaqoh",
          keterangan: "Belum absen lebih dari 60 menit",
          idCabang: s.idCabang,
        };

        const result = await sendTemplatedMessage(humas.nomorReminder, "reminder_absen_admin", payload);

        if (result && result.success) {
          await db.insert(logReminder).values({
            id: uuidv4(),
            idSantri: s.id,
            tanggal: wibDateString,
            createdAt: now
          });
          jumlahDikirim++;
        }
      }));
    }

    return NextResponse.json({ 
      success: true, 
      message: `Cron Reminder dieksekusi.`,
      data: { jumlahDikirim }
    });

  } catch (error: unknown) {
    console.error("[CRON REMINDER ERROR]", error);
    const message = error instanceof Error ? error.message : "Terjadi kesalahan internal.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
