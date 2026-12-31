"use server";

import { db } from "@/db";
import { santri, halaqoh } from "@/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireAdminAction, enforceCabangFilter } from "@/lib/auth-guard";

export async function getAlumniList() {
  const session = await requireAdminAction({ feature: "db.alumni" });
  const enforcedCabang = enforceCabangFilter(session);

  const query = db
    .select({
      id: santri.id,
      nomorInduk: santri.nomorInduk,
      namaLengkap: santri.namaLengkap,
      kontakOrtu: santri.kontakOrtu,
      statusSantri: santri.statusSantri,
      halaqoh: halaqoh.namaHalaqoh,
      idHalaqoh: santri.idHalaqoh,
      kodeQr: santri.kodeQr,
      hasFaceData: santri.dataVektorWajah,
      idCabang: santri.idCabang,
      tanggalAktif: santri.tanggalAktif,
    })
    .from(santri)
    .leftJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id))
    .where(
      enforcedCabang
        ? and(eq(santri.statusSantri, 'alumni'), eq(santri.idCabang, enforcedCabang))
        : eq(santri.statusSantri, 'alumni')
    );

  return await query.orderBy(desc(santri.id));
}

export async function aktifkanKembali(id: string) {
  const session = await requireAdminAction({ feature: "db.alumni" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .update(santri)
    .set({ statusSantri: 'aktif' })
    .where(enforcedCabang ? and(eq(santri.id, id), eq(santri.idCabang, enforcedCabang)) : eq(santri.id, id));
  revalidatePath("/alumni");
  revalidatePath("/santri");
  return { success: true };
}

import { deleteSantriCascade } from "@/lib/cascade-delete";

export async function hapusPermanen(id: string) {
  await requireAdminAction({ headAdminOnly: true });
  await deleteSantriCascade(id);
  revalidatePath("/alumni");
  revalidatePath("/santri");
  return { success: true };
}

