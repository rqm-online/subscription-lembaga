"use server";

import { db } from "@/db";
import { programDonasi, transaksiDonasi } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { enforceCabangFilter, getAdminSession, isHeadAdmin, requireAdminAction, verifyAdminDeletePassword } from "@/lib/auth-guard";
import { logAdminNotification } from "@/lib/admin-notifications";

async function getAdminId() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user?.id || null;
}

// Cloudinary config
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export async function uploadImageToCloudinaryDonasi(formData: FormData): Promise<string | null> {
  await requireAdminAction({ feature: "keuangan.wakaf" });
  const file = formData.get("file") as File | null;
  if (!file || file.size === 0) return null;

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const uploadResult = await new Promise<UploadApiResponse>((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        { folder: "program_donasi" },
        (error, result) => {
          if (error || !result) reject(error || new Error("Unknown upload error"));
          else resolve(result);
        }
      ).end(buffer);
    });
    return uploadResult.secure_url;
  } catch (error) {
    console.error("Gagal mengunggah gambar program donasi:", error);
    return null;
  }
}

export async function tambahProgram(judul: string, deskripsi: string, targetNominal: number, urlGambar: string | null) {
  const session = await requireAdminAction({ feature: "keuangan.wakaf" });
  const enforcedCabang = enforceCabangFilter(session);

  try {
    await db.insert(programDonasi).values({
      id: uuidv4(),
      idCabang: enforcedCabang || null,
      judul,
      deskripsi,
      targetNominal,
      terkumpul: 0,
      urlGambar,
      isAktif: true,
      waktuDibuat: new Date()
    });
    
    revalidatePath("/admin-keuangan/donasi");
    return { success: true, message: "Program donasi berhasil ditambahkan" };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : "Gagal menambah program" };
  }
}

export async function editProgram(id: string, judul: string, deskripsi: string, targetNominal: number, isAktif: boolean, urlGambar: string | null) {
  const session = await requireAdminAction({ feature: "keuangan.wakaf" });
  const enforcedCabang = enforceCabangFilter(session);

  try {
    const updateData: {
      judul: string;
      deskripsi: string;
      targetNominal: number;
      isAktif: boolean;
      urlGambar?: string;
    } = { judul, deskripsi, targetNominal, isAktif };
    if (urlGambar) updateData.urlGambar = urlGambar;

    await db
      .update(programDonasi)
      .set(updateData)
      .where(enforcedCabang ? and(eq(programDonasi.id, id), eq(programDonasi.idCabang, enforcedCabang)) : eq(programDonasi.id, id));
    
    revalidatePath("/admin-keuangan/donasi");
    return { success: true, message: "Program donasi berhasil diperbarui" };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : "Gagal mengubah program" };
  }
}

export async function hapusProgram(id: string, password?: string) {
  const session = await requireAdminAction({ feature: "keuangan.wakaf" });
  const enforcedCabang = enforceCabangFilter(session);
  if (!verifyAdminDeletePassword(password)) {
    return { success: false, message: "Password hapus salah atau ADMIN_DELETE_PASSWORD belum disetel!" };
  }

  try {
    const programArr = await db
      .select()
      .from(programDonasi)
      .where(enforcedCabang ? and(eq(programDonasi.id, id), eq(programDonasi.idCabang, enforcedCabang)) : eq(programDonasi.id, id));
    if (programArr.length === 0) return { success: false, message: "Program tidak ditemukan" };
    const p = programArr[0];

    // Hapus gambar jika ada
    if (p.urlGambar) {
      try {
        const parts = p.urlGambar.split('/');
        const filenameWithExt = parts.pop();
        const folderName = parts.pop();
        if (filenameWithExt && folderName) {
          const publicId = `${folderName}/${filenameWithExt.split('.')[0]}`;
          await cloudinary.uploader.destroy(publicId);
        }
      } catch {}
    }

    // Hapus transaksi donasi
    await db.delete(transaksiDonasi).where(eq(transaksiDonasi.idProgram, id));
    await db.delete(programDonasi).where(eq(programDonasi.id, id));
    
    revalidatePath("/admin-keuangan/donasi");
    return { success: true, message: "Program donasi dan riwayat transaksi berhasil dihapus permanen" };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : "Gagal menghapus program" };
  }
}

export async function verifikasiDonasi(idTransaksi: string) {
  const adminId = await getAdminId();
  if (!adminId) return { success: false, message: "Akses ditolak" };

  try {
    let notifDonasiNominal = 0;
    let notifJudulProgram = "Program Donasi";

    await db.transaction(async (tx) => {
      const claimed = await tx
        .update(transaksiDonasi)
        .set({ status: 'terverifikasi', waktuVerifikasi: new Date() })
        .where(and(eq(transaksiDonasi.id, idTransaksi), eq(transaksiDonasi.status, 'menunggu')))
        .returning();

      if (claimed.length === 0) {
        throw new Error("Transaksi tidak ditemukan atau sudah diproses");
      }

      const t = claimed[0];
      notifDonasiNominal = t.nominal;
      const pArr = await tx.select().from(programDonasi).where(eq(programDonasi.id, t.idProgram));
      if (pArr.length > 0) {
        const p = pArr[0];
        notifJudulProgram = p.judul;
        const cleanNominal = t.nominal;
        const newTerkumpul = p.terkumpul + cleanNominal;
        let newAktif = p.isAktif;

        if (newTerkumpul >= p.targetNominal && p.targetNominal > 0) {
          newAktif = false;
        }

        await tx.update(programDonasi)
          .set({ terkumpul: sql`${programDonasi.terkumpul} + ${cleanNominal}`, isAktif: newAktif })
          .where(eq(programDonasi.id, p.id));
      }
    });

    await logAdminNotification({
      kategori: "keuangan",
      judul: "Uang Masuk Donasi / Wakaf",
      pesan: `Uang masuk donasi "${notifJudulProgram}" sebesar Rp ${new Intl.NumberFormat("id-ID").format(notifDonasiNominal)} telah diverifikasi.`,
      tautan: "/admin-keuangan/donasi",
    });

    revalidatePath("/admin-keuangan/donasi");
    revalidatePath("/admin-keuangan/buku-kas");
    return { success: true, message: "Donasi berhasil diverifikasi" };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : "Gagal memverifikasi donasi" };
  }
}

export async function tolakDonasi(idTransaksi: string) {
  const adminId = await getAdminId();
  if (!adminId) return { success: false, message: "Akses ditolak" };

  try {
    const updated = await db.update(transaksiDonasi)
      .set({ status: 'dibatalkan', waktuVerifikasi: new Date() })
      .where(and(eq(transaksiDonasi.id, idTransaksi), eq(transaksiDonasi.status, 'menunggu')))
      .returning({ id: transaksiDonasi.id, nominal: transaksiDonasi.nominal });

    if (updated.length === 0) {
      return { success: false, message: "Transaksi tidak ditemukan atau sudah diproses" };
    }

    await logAdminNotification({
      kategori: "keuangan",
      judul: "Donasi Dibatalkan",
      pesan: `Transaksi donasi sebesar Rp ${new Intl.NumberFormat("id-ID").format(updated[0].nominal)} telah ditolak/dibatalkan.`,
      tautan: "/admin-keuangan/donasi",
    });

    revalidatePath("/admin-keuangan/donasi");
    return { success: true, message: "Donasi ditolak/dibatalkan" };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : "Gagal membatalkan donasi" };
  }
}

export async function hapusTransaksiDonasi(idTransaksi: string, password?: string) {
  const session = await getAdminSession();
  if (!session || !isHeadAdmin(session)) {
    return { success: false, message: "Akses ditolak: Memerlukan hak akses Superadmin." };
  }
  if (!verifyAdminDeletePassword(password)) {
    return { success: false, message: "Password hapus salah atau ADMIN_DELETE_PASSWORD belum disetel!" };
  }

  try {
    await db.transaction(async (tx) => {
      const deleted = await tx
        .delete(transaksiDonasi)
        .where(eq(transaksiDonasi.id, idTransaksi))
        .returning();

      if (deleted.length === 0) throw new Error("Transaksi tidak ditemukan");
      const t = deleted[0];

      if (t.status === 'terverifikasi') {
        const cleanNominal = t.nominal;
        await tx.update(programDonasi)
          .set({ terkumpul: sql`MAX(0, ${programDonasi.terkumpul} - ${cleanNominal})` })
          .where(eq(programDonasi.id, t.idProgram));
      }
    });

    revalidatePath("/admin-keuangan/donasi");
    revalidatePath("/admin-keuangan/buku-kas");
    return { success: true, message: "Transaksi donasi berhasil dihapus permanen" };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : "Gagal menghapus transaksi" };
  }
}

export async function resetProgramDonasi(id: string, password?: string) {
  const session = await getAdminSession();
  if (!session || !isHeadAdmin(session)) {
    return { success: false, message: "Akses ditolak: Memerlukan hak akses Superadmin." };
  }
  if (!verifyAdminDeletePassword(password)) {
    return { success: false, message: "Password reset salah atau ADMIN_DELETE_PASSWORD belum disetel!" };
  }

  try {
    // Delete all transactions for this program
    await db.delete(transaksiDonasi).where(eq(transaksiDonasi.idProgram, id));
    
    // Reset terkumpul to 0
    await db.update(programDonasi)
      .set({ terkumpul: 0 })
      .where(eq(programDonasi.id, id));
      
    revalidatePath("/admin-keuangan/donasi");
    return { success: true, message: "Program donasi berhasil di-reset (Semua riwayat dan nominal kembali ke 0)" };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : "Gagal mereset program" };
  }
}

export async function toggleProgramAktif(id: string, currentStatus: boolean) {
  const adminId = await getAdminId();
  if (!adminId) return { success: false, message: "Akses ditolak" };

  try {
    await db.update(programDonasi).set({ isAktif: !currentStatus }).where(eq(programDonasi.id, id));
    revalidatePath("/admin-keuangan/donasi");
    return { success: true, message: `Program berhasil di${!currentStatus ? 'aktifkan' : 'non-aktifkan'}` };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : "Gagal mengubah status program" };
  }
}
