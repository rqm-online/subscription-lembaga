"use server";

import { db } from "@/db";
import { halaqoh, mutabaahSetoran, santri } from "@/db/schema";
import { eq, desc, and, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { getGuruSession } from "../actions";
import { isFeatureLocked } from "@/lib/features";
import { getTenantLockedFeaturesById } from "@/lib/tenant";

async function getAuthorizedMutabaahGuruSession() {
  const session = await getGuruSession();
  if (!session) return null;
  const locked = await getTenantLockedFeaturesById(session.idCabang);
  if (isFeatureLocked(locked, "mutabaah.riwayat")) return null;
  return session;
}

async function getSessionGuruId() {
  const session = await getAuthorizedMutabaahGuruSession();
  return session?.id || null;
}

export async function getSantriHalaqohGuru() {
  const session = await getAuthorizedMutabaahGuruSession();
  const guruId = session?.id || null;
  if (!guruId) return { success: false, data: [] };

  try {
    const listHalaqoh = await db
      .select()
      .from(halaqoh)
      .where(
        session?.idCabang
          ? and(eq(halaqoh.idGuru, guruId), eq(halaqoh.idCabang, session.idCabang))
          : eq(halaqoh.idGuru, guruId)
      );
    if (listHalaqoh.length === 0) return { success: true, data: [] };

    // Fetch santri aktif saja beserta idHalaqoh
    const listSantri = await db.select({
      id: santri.id,
      namaLengkap: santri.namaLengkap,
      nomorInduk: santri.nomorInduk,
      idHalaqoh: halaqoh.id,
      namaHalaqoh: halaqoh.namaHalaqoh
    })
    .from(santri)
    .innerJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id))
    .where(
      session?.idCabang
        ? and(eq(halaqoh.idGuru, guruId), eq(santri.statusSantri, "aktif"), eq(santri.idCabang, session.idCabang))
        : and(eq(halaqoh.idGuru, guruId), eq(santri.statusSantri, "aktif"))
    )
    .orderBy(halaqoh.namaHalaqoh, santri.namaLengkap);

    return { success: true, data: listSantri };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function getRiwayatMutabaahGuru() {
  const guruId = await getSessionGuruId();
  if (!guruId) return { success: false, data: [] };

  try {
    const riwayat = await db.select({
      id: mutabaahSetoran.id,
      jenis: mutabaahSetoran.jenis,
      capaian: mutabaahSetoran.capaian,
      tanggal: mutabaahSetoran.tanggal,
      isSeenByOrtu: mutabaahSetoran.isSeenByOrtu,
      catatanOrtu: mutabaahSetoran.catatanOrtu,
      catatanGuru: mutabaahSetoran.catatanGuru,
      waktuDibuat: mutabaahSetoran.waktuDibuat,
      idSantri: mutabaahSetoran.idSantri,
      namaSantri: santri.namaLengkap,
      inputOleh: mutabaahSetoran.inputOleh
    })
    .from(mutabaahSetoran)
    .innerJoin(santri, eq(mutabaahSetoran.idSantri, santri.id))
    .innerJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id))
    .where(eq(halaqoh.idGuru, guruId))
    .orderBy(desc(mutabaahSetoran.waktuDibuat))
    .limit(100);

    return { success: true, data: riwayat };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function tambahSetoranMutabaahBatch(
  idSantriList: string[],
  jenis: 'mengaji' | 'hafalan',
  capaian: string,
  tanggal: string,
  catatanGuru: string = ""
) {
  const session = await getAuthorizedMutabaahGuruSession();
  const guruId = session?.id || null;
  if (!guruId) return { success: false, message: "Akses ditolak atau fitur mutaba'ah dikunci" };

  const uniqueIds = Array.from(new Set(idSantriList.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { success: false, message: "Pilih minimal 1 santri" };
  }
  if (!capaian.trim()) {
    return { success: false, message: "Capaian wajib diisi" };
  }

  try {
    // Pastikan semua santri yang dipilih benar-benar aktif & berada di halaqah guru ini
    const allowedRows = await db
      .select({ id: santri.id })
      .from(santri)
      .innerJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id))
      .where(
        and(
          inArray(santri.id, uniqueIds),
          eq(halaqoh.idGuru, guruId),
          eq(santri.statusSantri, 'aktif'),
          ...(session?.idCabang ? [eq(santri.idCabang, session.idCabang)] : [])
        )
      );

    const allowedIds = allowedRows.map((r) => r.id);
    if (allowedIds.length === 0) {
      return { success: false, message: "Tidak ada santri valid pada halaqah Anda" };
    }
    if (allowedIds.length !== uniqueIds.length) {
      return { success: false, message: "Sebagian santri tidak termasuk dalam halaqah Anda" };
    }

    const now = new Date();
    const rowsToInsert = allowedIds.map((idSantri) => ({
      id: uuidv4(),
      idSantri,
      idGuru: guruId,
      inputOleh: 'guru' as const,
      jenis,
      capaian: capaian.trim(),
      tanggal,
      catatanGuru: catatanGuru.trim(),
      waktuDibuat: now,
    }));

    await db.insert(mutabaahSetoran).values(rowsToInsert);

    revalidatePath("/portal-guru/mutabaah");
    revalidatePath("/dashboard/mutabaah");
    revalidatePath("/dashboard/mutabaah-progress");
    return {
      success: true,
      count: rowsToInsert.length,
      message: `${rowsToInsert.length} setoran santri berhasil disimpan`,
    };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : "Gagal menyimpan setoran" };
  }
}

export async function tambahSetoranMutabaah(idSantri: string, jenis: 'mengaji' | 'hafalan', capaian: string, tanggal: string, catatanGuru: string = "") {
  return await tambahSetoranMutabaahBatch([idSantri], jenis, capaian, tanggal, catatanGuru);
}

export async function editMutabaahGuru(idMutabaah: string, jenis: 'mengaji' | 'hafalan', capaian: string, tanggal: string, catatanGuru: string = "") {
  const guruId = await getSessionGuruId();
  if (!guruId) return { success: false, message: "Akses ditolak" };

  try {
    const updated = await db.update(mutabaahSetoran)
      .set({
        jenis,
        capaian: capaian.trim(),
        tanggal,
        catatanGuru: catatanGuru.trim()
      })
      .where(
        and(
          eq(mutabaahSetoran.id, idMutabaah),
          eq(mutabaahSetoran.idGuru, guruId),
          eq(mutabaahSetoran.isSeenByOrtu, false)
        )
      )
      .returning({ id: mutabaahSetoran.id });

    if (updated.length === 0) {
      return { success: false, message: "Setoran sudah dilihat orang tua (terkunci) atau tidak ditemukan." };
    }

    revalidatePath("/portal-guru/mutabaah");
    revalidatePath("/dashboard/mutabaah");
    revalidatePath("/dashboard/mutabaah-progress");
    return { success: true, message: "Setoran berhasil diubah" };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : "Gagal mengubah setoran" };
  }
}

export async function hapusMutabaahGuru(idMutabaah: string) {
  const guruId = await getSessionGuruId();
  if (!guruId) return { success: false, message: "Akses ditolak" };

  try {
    const deleted = await db
      .delete(mutabaahSetoran)
      .where(
        and(
          eq(mutabaahSetoran.id, idMutabaah),
          eq(mutabaahSetoran.idGuru, guruId),
          eq(mutabaahSetoran.isSeenByOrtu, false)
        )
      )
      .returning({ id: mutabaahSetoran.id });

    if (deleted.length === 0) {
      return { success: false, message: "Setoran sudah dilihat orang tua (terkunci) atau tidak ditemukan." };
    }

    revalidatePath("/portal-guru/mutabaah");
    revalidatePath("/dashboard/mutabaah");
    revalidatePath("/dashboard/mutabaah-progress");
    return { success: true, message: "Setoran berhasil dihapus" };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : "Gagal menghapus setoran" };
  }
}
