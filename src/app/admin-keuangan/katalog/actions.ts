"use server";

import { db } from "@/db";
import { katalogKebutuhan, pesananKebutuhan, santri, keuanganTabungan } from "@/db/schema";
import { eq, desc, and, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { cookies } from "next/headers";

import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { enforceCabangFilter, getAdminSession, isHeadAdmin, requireAdminAction, verifyAdminDeletePassword } from "@/lib/auth-guard";
import { logAdminNotification } from "@/lib/admin-notifications";

async function getAdminId() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user?.id || null;
}

// ----------------------
// KATALOG BARANG
// ----------------------

import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

export async function uploadImageToCloudinaryKebutuhan(formData: FormData) {
  await requireAdminAction({ feature: "keuangan.katalog" });
  const file = formData.get("file") as File;
  if (!file || file.size === 0) {
    throw new Error("Tidak ada file yang diunggah.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  return new Promise<string>((resolve, reject) => {
    cloudinary.uploader.upload_stream(
      { folder: "kebutuhan_santri", resource_type: "image" },
      (error, result) => {
        if (error || !result) reject(error);
        else resolve(result.secure_url);
      }
    ).end(buffer);
  });
}

export async function getKatalogAdmin() {
  const session = await requireAdminAction({ feature: "keuangan.katalog" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    const list = enforcedCabang
      ? await db.select().from(katalogKebutuhan).where(eq(katalogKebutuhan.idCabang, enforcedCabang)).orderBy(desc(katalogKebutuhan.waktuDibuat))
      : await db.select().from(katalogKebutuhan).orderBy(desc(katalogKebutuhan.waktuDibuat));
    return { success: true, data: list };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function tambahKatalog(nama: string, deskripsi: string, kategori: 'gratis' | 'berbayar', harga: number, stok: number, urlGambar: string) {
  const session = await requireAdminAction({ feature: "keuangan.katalog" });
  const enforcedCabang = enforceCabangFilter(session);

  try {
    await db.insert(katalogKebutuhan).values({
      id: uuidv4(),
      idCabang: enforcedCabang || null,
      nama,
      deskripsi,
      kategori,
      harga: kategori === 'gratis' ? 0 : harga,
      stok,
      urlGambar,
      isAktif: true,
      waktuDibuat: new Date()
    });
    revalidatePath("/admin-keuangan/katalog");
    return { success: true, message: "Barang berhasil ditambahkan ke katalog" };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function editKatalog(id: string, nama: string, deskripsi: string, kategori: 'gratis' | 'berbayar', harga: number, stok: number, urlGambar: string, isAktif: boolean) {
  const session = await requireAdminAction({ feature: "keuangan.katalog" });
  const enforcedCabang = enforceCabangFilter(session);

  try {
    await db.update(katalogKebutuhan)
      .set({
        nama,
        deskripsi,
        kategori,
        harga: kategori === 'gratis' ? 0 : harga,
        stok,
        urlGambar,
        isAktif
      })
      .where(enforcedCabang ? and(eq(katalogKebutuhan.id, id), eq(katalogKebutuhan.idCabang, enforcedCabang)) : eq(katalogKebutuhan.id, id));
    revalidatePath("/admin-keuangan/katalog");
    return { success: true, message: "Barang berhasil diperbarui" };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function hapusKatalog(id: string, password?: string) {
  const session = await requireAdminAction({ feature: "keuangan.katalog" });
  const enforcedCabang = enforceCabangFilter(session);
  if (!verifyAdminDeletePassword(password)) {
    return { success: false, message: "Password hapus salah atau ADMIN_DELETE_PASSWORD belum disetel!" };
  }

  try {
    const barangArr = await db
      .select()
      .from(katalogKebutuhan)
      .where(enforcedCabang ? and(eq(katalogKebutuhan.id, id), eq(katalogKebutuhan.idCabang, enforcedCabang)) : eq(katalogKebutuhan.id, id));
    if (barangArr.length === 0) return { success: false, message: "Barang tidak ditemukan" };
    const barang = barangArr[0];

    // Hapus gambar dari Cloudinary jika ada
    if (barang.urlGambar) {
      try {
        const parts = barang.urlGambar.split('/');
        const filenameWithExt = parts.pop();
        const folderName = parts.pop();
        if (filenameWithExt && folderName) {
          const filename = filenameWithExt.split('.')[0];
          const publicId = `${folderName}/${filename}`;
          await cloudinary.uploader.destroy(publicId);
        }
      } catch (err) {
        console.error("Gagal menghapus gambar Cloudinary:", err);
      }
    }

    // Hapus riwayat pesanan terkait
    await db.delete(pesananKebutuhan).where(eq(pesananKebutuhan.idKatalog, id));
    
    // Hapus barang dari katalog
    await db.delete(katalogKebutuhan).where(eq(katalogKebutuhan.id, id));
    
    revalidatePath("/admin-keuangan/katalog");
    return { success: true, message: "Barang berhasil dihapus secara permanen" };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

// ----------------------
// PESANAN MASUK
// ----------------------

export async function getPesananMasuk() {
  const session = await requireAdminAction({ feature: "keuangan.katalog" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    const list = await db.select({
      id: pesananKebutuhan.id,
      status: pesananKebutuhan.status,
      waktuPesan: pesananKebutuhan.waktuPesan,
      waktuSelesai: pesananKebutuhan.waktuSelesai,
      hargaSaatPesan: pesananKebutuhan.hargaSaatPesan,
      keterangan: pesananKebutuhan.keterangan,
      idSantri: santri.id,
      namaSantri: santri.namaLengkap,
      nis: santri.nomorInduk,
      namaBarang: katalogKebutuhan.nama,
      kategori: katalogKebutuhan.kategori
    })
    .from(pesananKebutuhan)
    .innerJoin(santri, eq(pesananKebutuhan.idSantri, santri.id))
    .innerJoin(katalogKebutuhan, eq(pesananKebutuhan.idKatalog, katalogKebutuhan.id))
    .where(enforcedCabang ? eq(santri.idCabang, enforcedCabang) : undefined)
    .orderBy(desc(pesananKebutuhan.waktuPesan));

    return { success: true, data: list };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function selesaikanPesanan(idPesanan: string) {
  const adminId = await getAdminId();
  if (!adminId) return { success: false, message: "Akses ditolak" };

  try {
    const updated = await db.update(pesananKebutuhan)
      .set({
        status: 'selesai',
        waktuSelesai: new Date()
      })
      .where(and(eq(pesananKebutuhan.id, idPesanan), eq(pesananKebutuhan.status, 'menunggu')))
      .returning({
        id: pesananKebutuhan.id,
        hargaSaatPesan: pesananKebutuhan.hargaSaatPesan,
      });

    if (updated.length === 0) return { success: false, message: "Pesanan tidak ditemukan atau status sudah diproses" };

    const item = updated[0];
    await logAdminNotification({
      kategori: "keuangan",
      judul: "Pesanan Kebutuhan Diselesaikan",
      pesan: `Pesanan kebutuhan santri${item.hargaSaatPesan > 0 ? ` senilai Rp ${new Intl.NumberFormat("id-ID").format(item.hargaSaatPesan)}` : " (Gratis)"} telah ditandai selesai.`,
      tautan: "/admin-keuangan/katalog",
    });

    revalidatePath("/admin-keuangan/katalog");
    return { success: true, message: "Pesanan diselesaikan" };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function batalkanPesanan(idPesanan: string, alasan: string) {
  const adminId = await getAdminId();
  if (!adminId) return { success: false, message: "Akses ditolak" };

  try {
    let hadRefund = false;
    await db.transaction(async (tx) => {
      const claimed = await tx.update(pesananKebutuhan)
        .set({
          status: 'dibatalkan',
          waktuSelesai: new Date(),
          keterangan: alasan || "Dibatalkan oleh Admin"
        })
        .where(and(eq(pesananKebutuhan.id, idPesanan), eq(pesananKebutuhan.status, 'menunggu')))
        .returning();

      if (claimed.length === 0) {
        throw new Error("Pesanan tidak ditemukan atau sudah diproses");
      }

      const p = claimed[0];

      // Kembalikan stok barang
      await tx.update(katalogKebutuhan)
        .set({ stok: sql`${katalogKebutuhan.stok} + 1` })
        .where(eq(katalogKebutuhan.id, p.idKatalog));

      // Jika berbayar, kembalikan saldo tabungan
      if (p.idTransaksiTabungan && p.hargaSaatPesan > 0) {
        hadRefund = true;
        await tx.insert(keuanganTabungan).values({
          id: uuidv4(),
          idSantri: p.idSantri,
          jenis: 'setor',
          nominal: p.hargaSaatPesan,
          keterangan: "Pengembalian Dana (Refund) - Batal Kebutuhan Santri",
          tanggal: new Date(),
          idAdmin: adminId
        });

        await tx.update(santri)
          .set({ saldoTabungan: sql`COALESCE(${santri.saldoTabungan}, 0) + ${p.hargaSaatPesan}` })
          .where(eq(santri.id, p.idSantri));
      }
    });

    await logAdminNotification({
      kategori: "keuangan",
      judul: "Pesanan Kebutuhan Dibatalkan",
      pesan: `Pesanan kebutuhan santri dibatalkan${hadRefund ? " dan saldo tabungan dikembalikan" : ""}.`,
      tautan: "/admin-keuangan/katalog",
    });

    revalidatePath("/admin-keuangan/katalog");
    return { success: true, message: "Pesanan berhasil dibatalkan" + (hadRefund ? " dan saldo dikembalikan." : ".") };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function hapusPesanan(idPesanan: string, password?: string) {
  const session = await getAdminSession();
  if (!session || !isHeadAdmin(session)) {
    return { success: false, message: "Akses ditolak: Memerlukan hak akses Superadmin." };
  }
  if (!verifyAdminDeletePassword(password)) {
    return { success: false, message: "Password hapus salah atau ADMIN_DELETE_PASSWORD belum disetel!" };
  }
  const adminId = session.user.id;

  try {
    await db.transaction(async (tx) => {
      const deleted = await tx
        .delete(pesananKebutuhan)
        .where(eq(pesananKebutuhan.id, idPesanan))
        .returning();

      if (deleted.length === 0) throw new Error("Pesanan tidak ditemukan");
      const p = deleted[0];

      if (p.status === 'menunggu') {
        await tx.update(katalogKebutuhan)
          .set({ stok: sql`${katalogKebutuhan.stok} + 1` })
          .where(eq(katalogKebutuhan.id, p.idKatalog));

        if (p.idTransaksiTabungan && p.hargaSaatPesan > 0) {
          await tx.insert(keuanganTabungan).values({
            id: uuidv4(),
            idSantri: p.idSantri,
            jenis: 'setor',
            nominal: p.hargaSaatPesan,
            keterangan: 'Refund Hapus Pesanan',
            tanggal: new Date(),
            idAdmin: adminId
          });

          await tx.update(santri)
            .set({ saldoTabungan: sql`COALESCE(${santri.saldoTabungan}, 0) + ${p.hargaSaatPesan}` })
            .where(eq(santri.id, p.idSantri));
        }
      }
    });

    revalidatePath("/admin-keuangan/katalog");
    return { success: true, message: "Riwayat pesanan berhasil dihapus" };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}
