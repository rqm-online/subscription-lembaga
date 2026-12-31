import { NextResponse } from "next/server";
import { db } from "@/db";
import { santri, notifikasiPortal } from "@/db/schema";
import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { verifyCronSecret } from "@/lib/auth-guard";
import { getWibDateParts, getWibDayBounds } from "@/lib/date";
import { chunkArray, DB_BATCH_INSERT_SIZE } from "@/lib/batch";
import { getActiveLicensedTenants } from "@/lib/tenant";
import { isFeatureLocked } from "@/lib/features";

export const maxDuration = 60;

const REMINDER_JUDUL = "Tagihan Bulanan Baru";

export async function GET(request: Request) {
  const authError = verifyCronSecret(request);
  if (authError) return authError;

  try {
    const now = new Date();
    const wibNow = getWibDateParts(now);

    // Pastikan ini berjalan di tanggal 26 WIB
    if (wibNow.day !== 26) {
      return NextResponse.json({ success: false, message: "Bukan tanggal 26 di WIB" });
    }

    const activeTenants = await getActiveLicensedTenants(now);
    const eligibleTenantIds = activeTenants
      .filter(
        (t) =>
          !isFeatureLocked(t.fiturTerkunci, "keuangan.pembayaran") &&
          !isFeatureLocked(t.fiturTerkunci, "portal.ortu")
      )
      .map((t) => t.id);

    if (eligibleTenantIds.length === 0) {
      return NextResponse.json({
        success: true,
        message: "Tidak ada lembaga aktif yang mengaktifkan fitur pembayaran & portal ortu.",
        data: { jumlahDikirim: 0 },
      });
    }

    const { start: startOfDayWIB, end: endOfDayWIB } = getWibDayBounds(wibNow.isoDateString);

    const [daftarSantri, existingNotifs] = await Promise.all([
      db
        .select({ id: santri.id })
        .from(santri)
        .where(and(eq(santri.statusSantri, "aktif"), inArray(santri.idCabang, eligibleTenantIds))),
      db.select({ idSantri: notifikasiPortal.idSantri })
        .from(notifikasiPortal)
        .where(
          and(
            eq(notifikasiPortal.judul, REMINDER_JUDUL),
            gte(notifikasiPortal.tanggal, startOfDayWIB),
            lt(notifikasiPortal.tanggal, endOfDayWIB)
          )
        ),
    ]);

    const notifiedSet = new Set(existingNotifs.map((n) => n.idSantri));

    const insertData = daftarSantri
      .filter((s) => !notifiedSet.has(s.id))
      .map((s) => ({
        id: uuidv4(),
        idSantri: s.id,
        judul: REMINDER_JUDUL,
        isi: "Infaq dan Kas Bulanan sudah bisa ditunaikan.",
        jenis: "info",
        isRead: false,
        tanggal: now,
      }));

    for (const batch of chunkArray(insertData, DB_BATCH_INSERT_SIZE)) {
      await db.insert(notifikasiPortal).values(batch);
    }

    return NextResponse.json({
      success: true,
      message: `Cron Reminder Keuangan dieksekusi.`,
      data: {
        jumlahDikirim: insertData.length
      }
    });

  } catch (error: unknown) {
    console.error("[CRON REMINDER KEUANGAN ERROR]", error);
    const message = error instanceof Error ? error.message : "Terjadi kesalahan internal.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
