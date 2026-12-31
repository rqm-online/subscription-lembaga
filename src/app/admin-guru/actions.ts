"use server";

import { db } from "@/db";
import { guru, kontrakGuru } from "@/db/schema";
import { eq, desc, and, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { enforceCabangFilter, requireAdminAction } from "@/lib/auth-guard";
import { deleteGurusCascade } from "@/lib/cascade-delete";
import { logAdminNotification } from "@/lib/admin-notifications";

export async function getGuruList() {
  const session = await requireAdminAction({ feature: "db.guru" });
  const enforcedCabang = enforceCabangFilter(session);
  
  const query = enforcedCabang
    ? db.select().from(guru).where(eq(guru.idCabang, enforcedCabang)).orderBy(desc(guru.id))
    : db.select().from(guru).orderBy(desc(guru.id));

  const result = await query;
  return result.map(g => ({
    ...g,
    hasFaceData: !!g.dataVektorWajah
  }));
}

export async function addGuru(data: any) {
  const session = await requireAdminAction({ feature: "db.guru" });
  const enforcedCabang = enforceCabangFilter(session);
  const id = uuidv4();
  try {
    await db.insert(guru).values({
      id,
      idCabang: enforcedCabang || null,
      nip: data.nip,
      namaLengkap: data.namaLengkap,
      kontakWa: data.kontakWa,
      jenisKelamin: data.jenisKelamin,
      tempatLahir: data.tempatLahir,
      tanggalLahir: data.tanggalLahir,
      alamat: data.alamat,
      statusAktif: data.statusAktif,
      isGuruPrivat: data.isGuruPrivat,
      kodeQr: data.nip, // Auto-assign QR = NIP
      tanggalMasuk: data.tanggalMasuk ? new Date(data.tanggalMasuk) : new Date(),
    });
    await logAdminNotification({
      kategori: "guru",
      judul: "Data Guru Baru Ditambahkan",
      pesan: `${data.namaLengkap} (NIP ${data.nip}) telah ditambahkan ke daftar pengajar.`,
      tautan: "/admin-guru",
      idCabang: enforcedCabang || null,
    });
    revalidatePath("/admin-guru");
    return { success: true, message: "Guru berhasil ditambahkan" };
  } catch (error: any) {
    console.error(error);
    return { success: false, message: error.message || "Gagal menambahkan guru" };
  }
}

export async function updateGuru(id: string, data: any) {
  const session = await requireAdminAction({ feature: "db.guru" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    await db.update(guru).set({
      nip: data.nip,
      namaLengkap: data.namaLengkap,
      kontakWa: data.kontakWa,
      jenisKelamin: data.jenisKelamin,
      tempatLahir: data.tempatLahir,
      tanggalLahir: data.tanggalLahir,
      alamat: data.alamat,
      statusAktif: data.statusAktif,
      isGuruPrivat: data.isGuruPrivat,
      tanggalMasuk: data.tanggalMasuk ? new Date(data.tanggalMasuk) : undefined,
    }).where(enforcedCabang ? and(eq(guru.id, id), eq(guru.idCabang, enforcedCabang)) : eq(guru.id, id));
    revalidatePath("/admin-guru");
    return { success: true, message: "Data guru berhasil diubah" };
  } catch (error: any) {
    return { success: false, message: error.message || "Gagal merubah data guru" };
  }
}

export async function deleteGurus(ids: string[]) {
  const session = await requireAdminAction({ feature: "db.guru" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    let targetIds = ids;
    if (enforcedCabang && ids.length > 0) {
      const owned = await db
        .select({ id: guru.id })
        .from(guru)
        .where(and(inArray(guru.id, ids), eq(guru.idCabang, enforcedCabang)));
      targetIds = owned.map((g) => g.id);
    }
    await deleteGurusCascade(targetIds);
    revalidatePath("/admin-guru");
    return { success: true };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

export async function updateGuruFaceData(id: string, faceData: string) {
  const session = await requireAdminAction({ feature: "db.guru" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    await db.update(guru).set({
      dataVektorWajah: faceData
    }).where(enforcedCabang ? and(eq(guru.id, id), eq(guru.idCabang, enforcedCabang)) : eq(guru.id, id));
    revalidatePath("/admin-guru");
    return { success: true };
  } catch (e: any) {
    return { success: false, message: e.message };
  }
}

export async function getKontrakByGuruId(idGuru: string) {
  const session = await requireAdminAction({ feature: "db.guru" });
  const enforcedCabang = enforceCabangFilter(session);
  if (enforcedCabang) {
    const [own] = await db
      .select({ id: guru.id })
      .from(guru)
      .where(and(eq(guru.id, idGuru), eq(guru.idCabang, enforcedCabang)))
      .limit(1);
    if (!own) return [];
  }
  return await db.select().from(kontrakGuru).where(eq(kontrakGuru.idGuru, idGuru)).orderBy(desc(kontrakGuru.createdAt));
}

export async function saveKontrakGuru(data: any) {
  const session = await requireAdminAction({ feature: "db.guru" });
  const enforcedCabang = enforceCabangFilter(session);
  if (enforcedCabang) {
    const [own] = await db
      .select({ id: guru.id })
      .from(guru)
      .where(and(eq(guru.id, data.idGuru), eq(guru.idCabang, enforcedCabang)))
      .limit(1);
    if (!own) return { success: false, message: "Guru tidak ditemukan di lembaga Anda." };
  }
  try {
    const isPermanen = data.jenisKontrak === 'permanen';
    
    if (data.id) {
      await db.update(kontrakGuru).set({
        jabatan: data.jabatan,
        jenisKontrak: data.jenisKontrak,
        tanggalMulai: isPermanen || !data.tanggalMulai ? null : new Date(data.tanggalMulai),
        tanggalSelesai: isPermanen || !data.tanggalSelesai ? null : new Date(data.tanggalSelesai),
        satuanKafalah: parseFloat(String(data.satuanKafalah).replace(/\./g, '')),
        statusKontrak: data.statusKontrak
      }).where(eq(kontrakGuru.id, data.id));
    } else {
      await db.insert(kontrakGuru).values({
        id: uuidv4(),
        idGuru: data.idGuru,
        jabatan: data.jabatan,
        jenisKontrak: data.jenisKontrak,
        tanggalMulai: isPermanen || !data.tanggalMulai ? null : new Date(data.tanggalMulai),
        tanggalSelesai: isPermanen || !data.tanggalSelesai ? null : new Date(data.tanggalSelesai),
        satuanKafalah: parseFloat(String(data.satuanKafalah).replace(/\./g, '')),
        statusKontrak: 'menunggu_ttd',
        createdAt: new Date()
      });
    }
    revalidatePath("/admin-guru");
    return { success: true, message: "Kontrak berhasil disimpan" };
  } catch (e: any) {
    return { success: false, message: e.message };
  }
}
