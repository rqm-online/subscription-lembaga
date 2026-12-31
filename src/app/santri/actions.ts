"use server";

import { db } from "@/db";
import { santri, halaqoh } from "@/db/schema";
import { eq, desc, and, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { requireAdminAction, enforceCabangFilter } from "@/lib/auth-guard";
import { logAdminNotification } from "@/lib/admin-notifications";
import { deleteSantriCascade } from "@/lib/cascade-delete";

export async function getSantriList() {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);

  let query = db
    .select({
      id: santri.id,
      nomorInduk: santri.nomorInduk,
      namaLengkap: santri.namaLengkap,
      kontakOrtu: santri.kontakOrtu,
      statusSantri: santri.statusSantri,
      halaqoh: halaqoh.namaHalaqoh,
      idHalaqoh: santri.idHalaqoh,
      idSesiAbsensi: santri.idSesiAbsensi,
      kodeQr: santri.kodeQr,
      hasFaceData: santri.dataVektorWajah,
      idCabang: santri.idCabang,
      tempatLahir: santri.tempatLahir,
      tanggalLahir: santri.tanggalLahir,
        tanggalAktif: santri.tanggalAktif,
      jenisKelamin: santri.jenisKelamin,
      alamatLengkap: santri.alamatLengkap,
      isAlamatDomisiliSama: santri.isAlamatDomisiliSama,
      alamatDomisili: santri.alamatDomisili,
      jenjangSekolah: santri.jenjangSekolah,
      jenjangSekolahLainnya: santri.jenjangSekolahLainnya,
      namaSekolah: santri.namaSekolah,
      kelasSekolah: santri.kelasSekolah,
      ikutLes: santri.ikutLes,
      hariLes: santri.hariLes,
      jamLesMulai: santri.jamLesMulai,
      jamLesSelesai: santri.jamLesSelesai,
      namaAyah: santri.namaAyah,
      pekerjaanAyah: santri.pekerjaanAyah,
      pekerjaanAyahLainnya: santri.pekerjaanAyahLainnya,
      instansiAyah: santri.instansiAyah,
      namaIbu: santri.namaIbu,
      pekerjaanIbu: santri.pekerjaanIbu,
      pekerjaanIbuLainnya: santri.pekerjaanIbuLainnya,
      instansiIbu: santri.instansiIbu,
    })
    .from(santri)
    .leftJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id));

  if (enforcedCabang) {
    query = query.where(eq(santri.idCabang, enforcedCabang)) as any;
  }

  return await query.orderBy(desc(santri.id));
}

export async function getHalaqohList() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  return enforcedCabang
    ? await db.select().from(halaqoh).where(eq(halaqoh.idCabang, enforcedCabang))
    : await db.select().from(halaqoh);
}

export async function createSantri(data: any) {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  const targetCabang = enforcedCabang || data.idCabang || null;

  let nipGenerator = data.nomorInduk;
  if (!nipGenerator || nipGenerator.trim() === "") {
    const yearPrefix = `0${new Date().getFullYear().toString().slice(-2)}`;
    let isUnique = false;
    while (!isUnique) {
      const random5 = Math.floor(10000 + Math.random() * 90000).toString(); // 5 digit random
      nipGenerator = `${yearPrefix}${random5}`;
      const [existing] = await db.select().from(santri).where(eq(santri.nomorInduk, nipGenerator));
      if (!existing) {
        isUnique = true;
      }
    }
  }

  // Generate a friendly QR string if none is provided
  const finalQr = nipGenerator;

  await db.insert(santri).values({
    id: uuidv4(),
    idCabang: targetCabang,
    nomorInduk: nipGenerator,
    namaLengkap: data.namaLengkap,
    idHalaqoh: data.idHalaqoh || null,
    idSesiAbsensi: data.idSesiAbsensi || null,
    kontakOrtu: data.kontakOrtu,
    statusSantri: data.statusSantri || "aktif",
    kodeQr: finalQr,
    tempatLahir: data.tempatLahir,
    tanggalLahir: data.tanggalLahir,
      tanggalAktif: data.tanggalAktif,
    jenisKelamin: data.jenisKelamin,
    alamatLengkap: data.alamatLengkap,
    isAlamatDomisiliSama: data.isAlamatDomisiliSama,
    alamatDomisili: data.alamatDomisili,
    jenjangSekolah: data.jenjangSekolah,
    jenjangSekolahLainnya: data.jenjangSekolahLainnya,
    namaSekolah: data.namaSekolah,
    kelasSekolah: data.kelasSekolah,
    ikutLes: data.ikutLes,
    hariLes: data.hariLes,
    jamLesMulai: data.jamLesMulai,
    jamLesSelesai: data.jamLesSelesai,
    namaAyah: data.namaAyah,
    pekerjaanAyah: data.pekerjaanAyah,
    pekerjaanAyahLainnya: data.pekerjaanAyahLainnya,
    instansiAyah: data.instansiAyah,
    namaIbu: data.namaIbu,
    pekerjaanIbu: data.pekerjaanIbu,
    pekerjaanIbuLainnya: data.pekerjaanIbuLainnya,
    instansiIbu: data.instansiIbu,
    adaSaudara: data.adaSaudara,
  });

  await logAdminNotification({
    kategori: "santri_psb",
    judul: "Santri Baru Ditambahkan",
    pesan: `${data.namaLengkap} (NIS ${nipGenerator}) telah didaftarkan ke data santri.`,
    tautan: "/santri",
    idCabang: targetCabang,
  });

  revalidatePath("/santri");
}

export async function updateSantri(id: string, data: any) {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  const updateData: any = {
    nomorInduk: data.nomorInduk,
    namaLengkap: data.namaLengkap,
    idHalaqoh: data.idHalaqoh || null,
    idSesiAbsensi: data.idSesiAbsensi || null,
    kontakOrtu: data.kontakOrtu,
    statusSantri: data.statusSantri,
    kodeQr: data.nomorInduk, // Always sync QR with NIS
    tempatLahir: data.tempatLahir,
    tanggalLahir: data.tanggalLahir,
      tanggalAktif: data.tanggalAktif,
    jenisKelamin: data.jenisKelamin,
    alamatLengkap: data.alamatLengkap,
    isAlamatDomisiliSama: data.isAlamatDomisiliSama,
    alamatDomisili: data.alamatDomisili,
    jenjangSekolah: data.jenjangSekolah,
    jenjangSekolahLainnya: data.jenjangSekolahLainnya,
    namaSekolah: data.namaSekolah,
    kelasSekolah: data.kelasSekolah,
    ikutLes: data.ikutLes,
    hariLes: data.hariLes,
    jamLesMulai: data.jamLesMulai,
    jamLesSelesai: data.jamLesSelesai,
    namaAyah: data.namaAyah,
    pekerjaanAyah: data.pekerjaanAyah,
    pekerjaanAyahLainnya: data.pekerjaanAyahLainnya,
    instansiAyah: data.instansiAyah,
    namaIbu: data.namaIbu,
    pekerjaanIbu: data.pekerjaanIbu,
    pekerjaanIbuLainnya: data.pekerjaanIbuLainnya,
    instansiIbu: data.instansiIbu,
    adaSaudara: data.adaSaudara,
  };

  await db
    .update(santri)
    .set(updateData)
    .where(enforcedCabang ? and(eq(santri.id, id), eq(santri.idCabang, enforcedCabang)) : eq(santri.id, id));
  revalidatePath("/santri");
}

export async function deleteSantri(id: string) {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  if (enforcedCabang) {
    const [own] = await db
      .select({ id: santri.id })
      .from(santri)
      .where(and(eq(santri.id, id), eq(santri.idCabang, enforcedCabang)))
      .limit(1);
    if (!own) return;
  }
  await deleteSantriCascade(id);
  revalidatePath("/santri");
}

export async function registerFace(id: string, vector: string) {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .update(santri)
    .set({ dataVektorWajah: vector })
    .where(enforcedCabang ? and(eq(santri.id, id), eq(santri.idCabang, enforcedCabang)) : eq(santri.id, id));
  revalidatePath("/santri");
}

export async function importSantriBatch(dataList: any[]) {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  if (!dataList || dataList.length === 0) return { success: true, count: 0 };
  
  let successCount = 0;
  
  // Ambil semua NIS yang sudah ada untuk pengecekan
  const existingSantri = await db.select({ nomorInduk: santri.nomorInduk }).from(santri);
  const existingNIS = new Set(existingSantri.map(s => s.nomorInduk));

  // Ambil data halaqoh lembaga untuk pencocokan nama
  const allHalaqoh = enforcedCabang
    ? await db.select().from(halaqoh).where(eq(halaqoh.idCabang, enforcedCabang))
    : await db.select().from(halaqoh);

  for (const item of dataList) {
    const nis = item["NIS"]?.toString().trim();
    const nama = item["Nama Lengkap"]?.toString().trim();
    const namaHalaqoh = item["Halaqoh"]?.toString().trim();
    const kontak = item["Kontak Wali"]?.toString().trim() || "-";
    const status = item["Status"]?.toString().trim() || "aktif";

    // Validasi field wajib
    if (!nis || !nama) continue;

    // Lewati jika NIS sudah ada
    if (existingNIS.has(nis)) continue;

    // Cari ID Halaqoh jika ada
    let idHalaqoh = null;
    if (namaHalaqoh) {
      const match = allHalaqoh.find(h => h.namaHalaqoh.toLowerCase() === namaHalaqoh.toLowerCase());
      if (match) {
        idHalaqoh = match.id;
      }
    }

    const finalQr = nis;

    await db.insert(santri).values({
      id: uuidv4(),
      idCabang: enforcedCabang || null,
      nomorInduk: nis,
      namaLengkap: nama,
      idHalaqoh: idHalaqoh,
      kontakOrtu: kontak,
      statusSantri: status,
      kodeQr: finalQr
    });

    existingNIS.add(nis); // tambahkan ke set lokal untuk mencegah duplikat dalam 1 file batch
    successCount++;
  }

  if (successCount > 0) {
    await logAdminNotification({
      kategori: "santri_psb",
      judul: "Impor Data Santri Selesai",
      pesan: `Sebanyak ${successCount} data santri baru berhasil diimpor secara massal.`,
      tautan: "/santri",
      idCabang: enforcedCabang || null,
    });
  }

  revalidatePath("/santri");
  return { success: true, count: successCount };
}

export async function jadikanAlumni(id: string) {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .update(santri)
    .set({ statusSantri: 'alumni' })
    .where(enforcedCabang ? and(eq(santri.id, id), eq(santri.idCabang, enforcedCabang)) : eq(santri.id, id));
  revalidatePath("/santri");
  revalidatePath("/alumni");
  return { success: true };
}

export async function jadikanAlumniBatch(ids: string[]) {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  if (ids.length > 0) {
    await db
      .update(santri)
      .set({ statusSantri: 'alumni' })
      .where(enforcedCabang ? and(inArray(santri.id, ids), eq(santri.idCabang, enforcedCabang)) : inArray(santri.id, ids));
  }
  revalidatePath("/santri");
  revalidatePath("/alumni");
  return { success: true };
}

export async function updateSesiBatch(ids: string[], idSesiAbsensi: string | null) {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  if (ids.length > 0) {
    await db
      .update(santri)
      .set({ idSesiAbsensi })
      .where(enforcedCabang ? and(inArray(santri.id, ids), eq(santri.idCabang, enforcedCabang)) : inArray(santri.id, ids));
  }
  revalidatePath("/santri");
  return { success: true };
}

export async function syncQRCodeBatch() {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  const allSantri = enforcedCabang
    ? await db.select({ id: santri.id, nomorInduk: santri.nomorInduk }).from(santri).where(eq(santri.idCabang, enforcedCabang))
    : await db.select({ id: santri.id, nomorInduk: santri.nomorInduk }).from(santri);
  
  for (const s of allSantri) {
    if (s.nomorInduk) {
      await db.update(santri).set({ kodeQr: s.nomorInduk }).where(eq(santri.id, s.id));
    }
  }
  
  revalidatePath("/santri");
  revalidatePath("/alumni");
  return { success: true, count: allSantri.length };
}

export async function updateHalaqoh(id: string, idHalaqoh: string | null) {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .update(santri)
    .set({ idHalaqoh })
    .where(enforcedCabang ? and(eq(santri.id, id), eq(santri.idCabang, enforcedCabang)) : eq(santri.id, id));
  revalidatePath("/santri");
  return { success: true };
}

export async function updateHalaqohBatch(ids: string[], idHalaqoh: string | null) {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  if (ids.length > 0) {
    await db
      .update(santri)
      .set({ idHalaqoh })
      .where(enforcedCabang ? and(inArray(santri.id, ids), eq(santri.idCabang, enforcedCabang)) : inArray(santri.id, ids));
  }
  revalidatePath("/santri");
  return { success: true };
}

export async function simpanVektorWajah(idSantri: string, dataVektor: string) {  
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  try {  
    await db
      .update(santri)
      .set({ dataVektorWajah: dataVektor })
      .where(enforcedCabang ? and(eq(santri.id, idSantri), eq(santri.idCabang, enforcedCabang)) : eq(santri.id, idSantri));  
    revalidatePath('/santri');  
    revalidatePath('/pindai-wajah');  
    return { success: true, message: 'Wajah berhasil didaftarkan' };  
  } catch (error: any) {  
    console.error('Gagal simpan vektor wajah:', error);  
    return { success: false, message: error.message };  
  }  
}  

export async function getAllSantriFaceVectors() {  
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  const list = await db
    .select({ id: santri.id, namaLengkap: santri.namaLengkap, dataVektorWajah: santri.dataVektorWajah })
    .from(santri)
    .where(enforcedCabang ? and(eq(santri.statusSantri, 'aktif'), eq(santri.idCabang, enforcedCabang)) : eq(santri.statusSantri, 'aktif'));  
  return list.filter((s: any) => s.dataVektorWajah !== null);  
}

export async function hapusVektorWajahBatch(ids: string[]) {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  if (ids.length > 0) {
    await db
      .update(santri)
      .set({ dataVektorWajah: null })
      .where(enforcedCabang ? and(inArray(santri.id, ids), eq(santri.idCabang, enforcedCabang)) : inArray(santri.id, ids));
  }
  revalidatePath('/santri');
  return { success: true };
}

export async function importVektorWajahBatch(dataList: any[]) {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  let count = 0;
  for (const item of dataList) {
    if (!item.nis || !item.vector) continue;
    await db
      .update(santri)
      .set({ dataVektorWajah: item.vector })
      .where(enforcedCabang ? and(eq(santri.nomorInduk, item.nis), eq(santri.idCabang, enforcedCabang)) : eq(santri.nomorInduk, item.nis));
    count++;
  }
  revalidatePath('/santri');
  return { success: true, count };
}

export async function updateSaudaraBatch(ids: string[], adaSaudara: boolean) {
  const session = await requireAdminAction({ feature: "db.santri" });
  const enforcedCabang = enforceCabangFilter(session);
  if (ids.length > 0) {
    await db
      .update(santri)
      .set({ adaSaudara })
      .where(enforcedCabang ? and(inArray(santri.id, ids), eq(santri.idCabang, enforcedCabang)) : inArray(santri.id, ids));
  }
  revalidatePath('/santri');
  return { success: true };
}
