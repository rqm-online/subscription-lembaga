"use server";

import { db } from "@/db";
import { mutabaahSetoran, santri, halaqoh, guru } from "@/db/schema";
import { and, eq, desc } from "drizzle-orm";
import { enforceCabangFilter, requireAdminAction } from "@/lib/auth-guard";
import { getWibDateParts } from "@/lib/date";
import { loadHolidayContext, getHolidayReasonAtInstant } from "@/lib/libur";

export async function getProgressMutabaahAdmin() {
  const session = await requireAdminAction({ feature: "mutabaah.progress" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    const now = new Date();
    const todayWibStr = getWibDateParts(now).isoDateString;
    const todayNoonMs = new Date(`${todayWibStr}T12:00:00.000+07:00`).getTime();

    const [dataSantri, semuaMutabaah, holidayCtx] = await Promise.all([
      db
        .select({
          id: santri.id,
          namaLengkap: santri.namaLengkap,
          nomorInduk: santri.nomorInduk,
          idHalaqoh: santri.idHalaqoh,
          namaHalaqoh: halaqoh.namaHalaqoh,
        })
        .from(santri)
        .leftJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id))
        .where(
          enforcedCabang
            ? and(eq(santri.statusSantri, "aktif"), eq(santri.idCabang, enforcedCabang))
            : eq(santri.statusSantri, "aktif")
        ),
      db
        .select({
          id: mutabaahSetoran.id,
          idSantri: mutabaahSetoran.idSantri,
          jenis: mutabaahSetoran.jenis,
          capaian: mutabaahSetoran.capaian,
          tanggal: mutabaahSetoran.tanggal,
          waktuDibuat: mutabaahSetoran.waktuDibuat,
          inputOleh: mutabaahSetoran.inputOleh,
          namaGuru: guru.namaLengkap,
          catatanGuru: mutabaahSetoran.catatanGuru,
        })
        .from(mutabaahSetoran)
        .innerJoin(santri, eq(mutabaahSetoran.idSantri, santri.id))
        .leftJoin(guru, eq(mutabaahSetoran.idGuru, guru.id))
        .where(enforcedCabang ? eq(santri.idCabang, enforcedCabang) : undefined)
        .orderBy(desc(mutabaahSetoran.tanggal), desc(mutabaahSetoran.waktuDibuat)),
      loadHolidayContext(enforcedCabang),
    ]);

    // Proses data berdasarkan tanggal setoran (bukan waktu klik simpan)
    const progressData = dataSantri.map(s => {
      const mutabaahSantri = semuaMutabaah.filter(m => m.idSantri === s.id);
      const latestMengaji = mutabaahSantri.find(m => m.jenis === 'mengaji') || null;
      const latestHafalan = mutabaahSantri.find(m => m.jenis === 'hafalan') || null;

      let terakhirUpdate: string | null = null;
      if (latestMengaji && latestHafalan) {
        terakhirUpdate = latestMengaji.tanggal >= latestHafalan.tanggal
          ? latestMengaji.tanggal
          : latestHafalan.tanggal;
      } else if (latestMengaji) {
        terakhirUpdate = latestMengaji.tanggal;
      } else if (latestHafalan) {
        terakhirUpdate = latestHafalan.tanggal;
      }

      // Hitung selisih hari kalender WIB dari tanggal setoran terakhir
      let hariTanpaUpdate = -1; // -1 artinya belum pernah
      if (terakhirUpdate) {
        const cleanLast = terakhirUpdate.slice(0, 10);
        const lastNoonMs = new Date(`${cleanLast}T12:00:00.000+07:00`).getTime();
        if (!Number.isNaN(lastNoonMs)) {
          hariTanpaUpdate = Math.max(0, Math.floor((todayNoonMs - lastNoonMs) / (1000 * 60 * 60 * 24)));
        }
      }

      const alasanLibur = getHolidayReasonAtInstant(holidayCtx, now, {
        idHalaqoh: s.idHalaqoh,
        isGuru: false,
      });

      return {
        idSantri: s.id,
        namaSantri: s.namaLengkap,
        nis: s.nomorInduk,
        namaHalaqoh: s.namaHalaqoh,
        mengaji: latestMengaji,
        hafalan: latestHafalan,
        terakhirUpdate,
        hariTanpaUpdate,
        isSedangLibur: Boolean(alasanLibur),
        alasanLibur,
      };
    });

    return { success: true, data: progressData };
  } catch (error: unknown) {
    return { success: false, message: error instanceof Error ? error.message : "Gagal memuat progress mutabaah" };
  }
}
