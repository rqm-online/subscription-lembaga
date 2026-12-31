"use server";

import { db } from "@/db";
import { katalogKebutuhan, pesananKebutuhan, keuanganTabungan, santri } from "@/db/schema";
import { eq, desc, and, gt, gte, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { getOrtuSession } from "../../actions";
import { logAdminNotification } from "@/lib/admin-notifications";
import { isFeatureLocked } from "@/lib/features";
import { getTenantLockedFeaturesById } from "@/lib/tenant";

export async function getKatalogOrtu() {
  const session = await getOrtuSession();
  if (!session) return { success: false, message: "Akses ditolak" };
  const locked = await getTenantLockedFeaturesById(session.idCabang);
  if (isFeatureLocked(locked, "keuangan.katalog")) {
    return { success: false, message: "Fitur kebutuhan santri tidak aktif pada paket lembaga Anda." };
  }
  try {
    const list = await db
      .select()
      .from(katalogKebutuhan)
      .where(
        session.idCabang
          ? and(eq(katalogKebutuhan.isAktif, true), eq(katalogKebutuhan.idCabang, session.idCabang))
          : eq(katalogKebutuhan.isAktif, true)
      )
      .orderBy(desc(katalogKebutuhan.waktuDibuat));
    return { success: true, data: list };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function getRiwayatPesananOrtu() {
  const session = await getOrtuSession();
  if (!session) return { success: false, message: "Akses ditolak" };
  const locked = await getTenantLockedFeaturesById(session.idCabang);
  if (isFeatureLocked(locked, "keuangan.katalog")) {
    return { success: false, message: "Fitur kebutuhan santri tidak aktif pada paket lembaga Anda." };
  }

  try {
    const list = await db.select({
      id: pesananKebutuhan.id,
      status: pesananKebutuhan.status,
      waktuPesan: pesananKebutuhan.waktuPesan,
      waktuSelesai: pesananKebutuhan.waktuSelesai,
      hargaSaatPesan: pesananKebutuhan.hargaSaatPesan,
      keterangan: pesananKebutuhan.keterangan,
      namaBarang: katalogKebutuhan.nama,
      kategori: katalogKebutuhan.kategori
    })
    .from(pesananKebutuhan)
    .innerJoin(katalogKebutuhan, eq(pesananKebutuhan.idKatalog, katalogKebutuhan.id))
    .where(eq(pesananKebutuhan.idSantri, session.id))
    .orderBy(desc(pesananKebutuhan.waktuPesan));

    return { success: true, data: list };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function buatPesanan(idKatalog: string) {
  const session = await getOrtuSession();
  if (!session) return { success: false, message: "Akses ditolak" };
  const locked = await getTenantLockedFeaturesById(session.idCabang);
  if (isFeatureLocked(locked, "keuangan.katalog")) {
    return { success: false, message: "Fitur kebutuhan santri tidak aktif pada paket lembaga Anda." };
  }
  const santriId = session.id;

  try {
    let namaBarang = "";
    let hargaBarang = 0;

    await db.transaction(async (tx) => {
      // 1. Ambil dan kurangi stok secara atomik (pastikan barang milik lembaga yang sama)
      const barangArr = await tx
        .select()
        .from(katalogKebutuhan)
        .where(
          session.idCabang
            ? and(eq(katalogKebutuhan.id, idKatalog), eq(katalogKebutuhan.idCabang, session.idCabang))
            : eq(katalogKebutuhan.id, idKatalog)
        );
      if (barangArr.length === 0) throw new Error("Barang tidak ditemukan");
      const barang = barangArr[0];
      if (!barang.isAktif) throw new Error("Barang sedang tidak tersedia");
      namaBarang = barang.nama;
      hargaBarang = barang.harga;

      const updatedBarang = await tx
        .update(katalogKebutuhan)
        .set({ stok: sql`${katalogKebutuhan.stok} - 1` })
        .where(and(eq(katalogKebutuhan.id, idKatalog), eq(katalogKebutuhan.isAktif, true), gt(katalogKebutuhan.stok, 0)))
        .returning({ id: katalogKebutuhan.id });

      if (updatedBarang.length === 0) {
        throw new Error("Stok barang sudah habis");
      }

      let idTransaksiTabungan: string | null = null;

      // 2. Jika berbayar, cek & potong saldo secara atomik
      if (barang.kategori === 'berbayar' && barang.harga > 0) {
        const debitedSantri = await tx
          .update(santri)
          .set({ saldoTabungan: sql`COALESCE(${santri.saldoTabungan}, 0) - ${barang.harga}` })
          .where(and(eq(santri.id, santriId), gte(santri.saldoTabungan, barang.harga)))
          .returning({ id: santri.id });

        if (debitedSantri.length === 0) {
          const s = await tx.select({ saldo: santri.saldoTabungan }).from(santri).where(eq(santri.id, santriId));
          const totalSaldo = s[0]?.saldo || 0;
          throw new Error(`Saldo tabungan tidak mencukupi. Saldo Anda: Rp ${totalSaldo.toLocaleString('id-ID')}`);
        }

        idTransaksiTabungan = uuidv4();
        await tx.insert(keuanganTabungan).values({
          id: idTransaksiTabungan,
          idSantri: santriId,
          jenis: 'belanja',
          nominal: barang.harga,
          keterangan: `Pesanan Kebutuhan: ${barang.nama}`,
          tanggal: new Date(),
          idAdmin: null
        });
      }

      // 3. Buat pesanan
      await tx.insert(pesananKebutuhan).values({
        id: uuidv4(),
        idSantri: santriId,
        idKatalog: barang.id,
        status: 'menunggu',
        hargaSaatPesan: barang.harga,
        waktuPesan: new Date(),
        idTransaksiTabungan: idTransaksiTabungan
      });
    });

    const hargaText =
      hargaBarang > 0
        ? ` (Rp ${new Intl.NumberFormat("id-ID").format(hargaBarang)})`
        : " (Gratis)";
    await logAdminNotification({
      kategori: "keuangan",
      judul: "Pesanan Kebutuhan Santri Baru",
      pesan: `${session.namaLengkap} memesan "${namaBarang}"${hargaText}.`,
      tautan: "/admin-keuangan/katalog",
      idCabang: session.idCabang || null,
    });

    revalidatePath("/portal-ortu/kebutuhan");
    return { success: true, message: "Pesanan berhasil dibuat!" };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}
