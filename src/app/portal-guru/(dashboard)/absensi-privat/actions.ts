"use server";

import { db } from "@/db";
import { absensiPrivat, santriPrivat } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { getGuruSession } from "../../actions";
import { isFeatureLocked } from "@/lib/features";
import { getTenantLockedFeaturesById } from "@/lib/tenant";

const VALID_STATUS_KEHADIRAN = new Set(["hadir", "izin", "alpa"]);

export async function submitAbsensiPrivat(formData: FormData) {
  try {
    const session = await getGuruSession();
    if (!session || !session.isGuruPrivat) {
      return { success: false, message: "Akses ditolak." };
    }
    const lockedFeatures = await getTenantLockedFeaturesById(session.idCabang);
    if (isFeatureLocked(lockedFeatures, "db.santri_privat")) {
      return { success: false, message: "Fitur kelas privat dikunci pada paket lembaga Anda." };
    }

    const idSantriPrivat = (formData.get("idSantriPrivat") as string)?.trim();
    const statusKehadiran = (formData.get("statusKehadiran") as string)?.trim();
    const capaianHafalan = formData.get("capaianHafalan") as string;
    
    if (!idSantriPrivat || !statusKehadiran || !VALID_STATUS_KEHADIRAN.has(statusKehadiran)) {
      return { success: false, message: "Pilih santri dan status kehadiran yang valid." };
    }

    const [targetSantri] = await db
      .select({ id: santriPrivat.id })
      .from(santriPrivat)
      .where(and(eq(santriPrivat.id, idSantriPrivat), eq(santriPrivat.statusSantri, "aktif")))
      .limit(1);

    if (!targetSantri) {
      return { success: false, message: "Santri privat tidak ditemukan atau tidak aktif." };
    }

    await db.insert(absensiPrivat).values({
      id: uuidv4(),
      idSantriPrivat,
      idGuru: session.id,
      waktuSesi: new Date(),
      statusKehadiran,
      capaianHafalan: capaianHafalan || null
    });

    revalidatePath("/portal-guru/absensi-privat");
    return { success: true, message: "Absensi privat berhasil disimpan." };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}
