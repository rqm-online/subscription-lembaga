"use server";

import { db } from "@/db";
import { mutabaahSetoran, santri, halaqoh, guru } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { enforceCabangFilter, requireAdminAction } from "@/lib/auth-guard";

export async function getSemuaMutabaahAdmin() {
  const session = await requireAdminAction({ feature: "mutabaah.riwayat" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    const data = await db.select({
      id: mutabaahSetoran.id,
      jenis: mutabaahSetoran.jenis,
      capaian: mutabaahSetoran.capaian,
      tanggal: mutabaahSetoran.tanggal,
      inputOleh: mutabaahSetoran.inputOleh,
      isSeenByOrtu: mutabaahSetoran.isSeenByOrtu,
      catatanOrtu: mutabaahSetoran.catatanOrtu,
      catatanGuru: mutabaahSetoran.catatanGuru,
      namaSantri: santri.namaLengkap,
      namaHalaqoh: halaqoh.namaHalaqoh,
      namaGuru: guru.namaLengkap
    })
    .from(mutabaahSetoran)
    .innerJoin(santri, eq(mutabaahSetoran.idSantri, santri.id))
    .leftJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id))
    .leftJoin(guru, eq(mutabaahSetoran.idGuru, guru.id))
    .where(enforcedCabang ? eq(santri.idCabang, enforcedCabang) : undefined)
    .orderBy(desc(mutabaahSetoran.waktuDibuat))
    .limit(200);

    return { success: true, data };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}
