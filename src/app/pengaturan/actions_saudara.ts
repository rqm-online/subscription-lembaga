"use server";

import { db } from "@/db";
import { keluarga, santri } from "@/db/schema";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { enforceCabangFilter, requireAdminAction } from "@/lib/auth-guard";

export async function getKeluargaWithSantri() {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  const keluargaList = await db
    .select()
    .from(keluarga)
    .where(enforcedCabang ? eq(keluarga.idCabang, enforcedCabang) : undefined)
    .orderBy(keluarga.namaWali);
  const santriList = await db
    .select({
      id: santri.id,
      namaLengkap: santri.namaLengkap,
      idKeluarga: santri.idKeluarga,
      nomorInduk: santri.nomorInduk,
    })
    .from(santri)
    .where(enforcedCabang ? eq(santri.idCabang, enforcedCabang) : undefined);

  return keluargaList.map((k) => ({
    ...k,
    anggota: santriList.filter((s) => s.idKeluarga === k.id),
  }));
}

export async function getSantriWithoutKeluarga() {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  return await db
    .select({
      id: santri.id,
      namaLengkap: santri.namaLengkap,
      nomorInduk: santri.nomorInduk,
    })
    .from(santri)
    .where(
      enforcedCabang
        ? and(isNull(santri.idKeluarga), eq(santri.idCabang, enforcedCabang))
        : isNull(santri.idKeluarga)
    )
    .orderBy(santri.namaLengkap);
}

export async function createKeluarga(namaKeluarga: string, santriIds: string[]) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  const idKeluarga = uuidv4();

  await db.insert(keluarga).values({
    id: idKeluarga,
    idCabang: enforcedCabang || null,
    namaWali: namaKeluarga,
  });

  if (santriIds.length > 0) {
    await db
      .update(santri)
      .set({ idKeluarga })
      .where(
        enforcedCabang
          ? and(inArray(santri.id, santriIds), eq(santri.idCabang, enforcedCabang))
          : inArray(santri.id, santriIds)
      );
  }

  revalidatePath("/pengaturan");
  return { success: true };
}

export async function removeSantriFromKeluarga(idSantri: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .update(santri)
    .set({ idKeluarga: null })
    .where(
      enforcedCabang
        ? and(eq(santri.id, idSantri), eq(santri.idCabang, enforcedCabang))
        : eq(santri.id, idSantri)
    );
  revalidatePath("/pengaturan");
  return { success: true };
}

export async function addSantriToKeluarga(idKeluarga: string, idSantri: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  if (enforcedCabang) {
    const [kel] = await db
      .select({ id: keluarga.id })
      .from(keluarga)
      .where(and(eq(keluarga.id, idKeluarga), eq(keluarga.idCabang, enforcedCabang)))
      .limit(1);
    if (!kel) {
      return { success: false, message: "Keluarga tidak ditemukan" };
    }
  }
  await db
    .update(santri)
    .set({ idKeluarga })
    .where(
      enforcedCabang
        ? and(eq(santri.id, idSantri), eq(santri.idCabang, enforcedCabang))
        : eq(santri.id, idSantri)
    );
  revalidatePath("/pengaturan");
  return { success: true };
}

export async function deleteKeluarga(idKeluarga: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .update(santri)
    .set({ idKeluarga: null })
    .where(
      enforcedCabang
        ? and(eq(santri.idKeluarga, idKeluarga), eq(santri.idCabang, enforcedCabang))
        : eq(santri.idKeluarga, idKeluarga)
    );

  await db
    .delete(keluarga)
    .where(
      enforcedCabang
        ? and(eq(keluarga.id, idKeluarga), eq(keluarga.idCabang, enforcedCabang))
        : eq(keluarga.id, idKeluarga)
    );

  revalidatePath("/pengaturan");
  return { success: true };
}
