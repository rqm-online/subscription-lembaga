"use server";

import { db } from "@/db";
import {
  keuanganBukuKas,
  keuanganKas,
  keuanganInfaq,
  keuanganPrivat,
  transaksiDonasi,
  pengaturanKeuangan,
  programDonasi,
  santri,
  santriPrivat,
  user,
} from "@/db/schema";
import { eq, and, between, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { getLaporanPenggajian } from "@/app/admin-penggajian/actions";
import { enforceCabangFilter, getAdminSession, requireAdminAction } from "@/lib/auth-guard";
import { getWibMonthBounds, getWibDateParts } from "@/lib/date";
import { logAdminNotification } from "@/lib/admin-notifications";

export interface BukuKasEntry {
  id: string;
  jenis: 'pemasukan' | 'pengeluaran';
  kategori: string;
  nominal: number;
  keterangan: string;
  tanggal: Date;
  isOtomatis: boolean;
  namaAdmin?: string;
}

export async function getBukuKasLengkap(
  bulan: number,
  tahun: number
): Promise<{
  success: boolean;
  data: BukuKasEntry[];
  totalPemasukan: number;
  totalPengeluaran: number;
  totalTitipanTabungan: number;
}> {
  const session = await getAdminSession();
  if (!session) return { success: false, data: [], totalPemasukan: 0, totalPengeluaran: 0, totalTitipanTabungan: 0 };
  const enforcedCabang = enforceCabangFilter(session);

  const { start: startDate, end: endDate } = getWibMonthBounds(bulan, tahun);

  const ledger: BukuKasEntry[] = [];
  let totalPemasukan = 0;
  let totalPengeluaran = 0;

  // 1. Ambil seluruh transaksi & pengaturan berdasarkan TANGGAL UANG DITERIMA (cash basis WIB) scoped per lembaga
  const [
    manualEntries,
    tagihanList,
    pembayaranOtomatisKas,
    pembayaranOtomatisInfaq,
    pembayaranPrivat,
    donasiTerverifikasi,
    kafalahRes,
    titipanRows,
  ] = await Promise.all([
    db.select({
      id: keuanganBukuKas.id,
      jenis: keuanganBukuKas.jenis,
      kategori: keuanganBukuKas.kategori,
      nominal: keuanganBukuKas.nominal,
      keterangan: keuanganBukuKas.keterangan,
      tanggal: keuanganBukuKas.tanggal,
      namaAdmin: user.name
    })
    .from(keuanganBukuKas)
    .leftJoin(user, eq(keuanganBukuKas.idAdmin, user.id))
    .where(
      enforcedCabang
        ? and(between(keuanganBukuKas.tanggal, startDate, endDate), eq(keuanganBukuKas.idCabang, enforcedCabang))
        : between(keuanganBukuKas.tanggal, startDate, endDate)
    ),
    enforcedCabang
      ? db.select().from(pengaturanKeuangan).where(eq(pengaturanKeuangan.idCabang, enforcedCabang))
      : db.select().from(pengaturanKeuangan),
    db.select({
      nominal: keuanganKas.nominal,
      idTagihan: keuanganKas.idTagihan,
      metodeBayar: keuanganKas.metodeBayar,
    })
    .from(keuanganKas)
    .innerJoin(santri, eq(keuanganKas.idSantri, santri.id))
    .where(
      enforcedCabang
        ? and(eq(keuanganKas.status, 'lunas'), between(keuanganKas.tanggalBayar, startDate, endDate), eq(santri.idCabang, enforcedCabang))
        : and(eq(keuanganKas.status, 'lunas'), between(keuanganKas.tanggalBayar, startDate, endDate))
    ),
    db.select({
      nominal: keuanganInfaq.nominal,
      idTagihan: keuanganInfaq.idTagihan,
      metodeBayar: keuanganInfaq.metodeBayar,
    })
    .from(keuanganInfaq)
    .innerJoin(santri, eq(keuanganInfaq.idSantri, santri.id))
    .where(
      enforcedCabang
        ? and(eq(keuanganInfaq.status, 'lunas'), between(keuanganInfaq.tanggalBayar, startDate, endDate), eq(santri.idCabang, enforcedCabang))
        : and(eq(keuanganInfaq.status, 'lunas'), between(keuanganInfaq.tanggalBayar, startDate, endDate))
    ),
    db.select({ nominalTagihan: keuanganPrivat.nominalTagihan })
      .from(keuanganPrivat)
      .innerJoin(santriPrivat, eq(keuanganPrivat.idSantriPrivat, santriPrivat.id))
      .where(
        enforcedCabang
          ? and(eq(keuanganPrivat.status, 'lunas'), between(keuanganPrivat.tanggalLunas, startDate, endDate), eq(santriPrivat.idCabang, enforcedCabang))
          : and(eq(keuanganPrivat.status, 'lunas'), between(keuanganPrivat.tanggalLunas, startDate, endDate))
      ),
    db.select({ nominal: transaksiDonasi.nominal })
      .from(transaksiDonasi)
      .innerJoin(programDonasi, eq(transaksiDonasi.idProgram, programDonasi.id))
      .where(
        enforcedCabang
          ? and(eq(transaksiDonasi.status, 'terverifikasi'), between(transaksiDonasi.waktuVerifikasi, startDate, endDate), eq(programDonasi.idCabang, enforcedCabang))
          : and(eq(transaksiDonasi.status, 'terverifikasi'), between(transaksiDonasi.waktuVerifikasi, startDate, endDate))
      ),
    getLaporanPenggajian(bulan, tahun),
    db.select({
      total: sql<number>`COALESCE(SUM(${santri.saldoTabungan}), 0)`,
    })
      .from(santri)
      .where(
        enforcedCabang
          ? and(eq(santri.statusSantri, 'aktif'), eq(santri.idCabang, enforcedCabang))
          : eq(santri.statusSantri, 'aktif')
      ),
  ]);

  const totalTitipanTabungan = Number(titipanRows[0]?.total || 0);

  manualEntries.forEach((entry) => {
    ledger.push({
      ...entry,
      jenis: entry.jenis as 'pemasukan' | 'pengeluaran',
      keterangan: entry.keterangan || '',
      isOtomatis: false,
      namaAdmin: entry.namaAdmin || 'Admin'
    });
    if (entry.jenis === 'pemasukan') totalPemasukan += entry.nominal;
    else totalPengeluaran += entry.nominal;
  });

  // 2. Transaksi Otomatis (Kas, Infaq, Privat, Donasi)
  // Catatan akuntansi: Dana top-up tabungan disimpan sebagai "Titipan Tabungan" (bukan pendapatan lembaga).
  // Saat santri melunasi Kas/Infaq via potong_saldo, uang berpindah dari Titipan Tabungan ke pendapatan lembaga
  // sehingga tetap dihitung di sini tanpa dobel-hitung.
  const tagihanKas = tagihanList.find(t => t.kode === 'KAS_BULANAN' || t.namaPembayaran.toLowerCase().includes('kas'));
  const tagihanInfaq = tagihanList.find(t => t.namaPembayaran.toLowerCase().includes('infaq'));

  let totalKas = 0;
  let totalInfaq = 0;

  for (const p of pembayaranOtomatisKas) {
    if (tagihanInfaq && p.idTagihan === tagihanInfaq.id) {
      totalInfaq += p.nominal;
    } else {
      totalKas += p.nominal;
    }
  }

  for (const p of pembayaranOtomatisInfaq) {
    if (tagihanKas && p.idTagihan === tagihanKas.id) {
      totalKas += p.nominal;
    } else {
      totalInfaq += p.nominal;
    }
  }

  const totalPrivat = pembayaranPrivat.reduce((sum, p) => sum + p.nominalTagihan, 0);
  const totalDonasi = donasiTerverifikasi.reduce((sum, d) => sum + d.nominal, 0);

  // Tanggal default untuk transaksi otomatis (Akhir Bulan WIB, atau hari ini jika bulan berjalan)
  const today = new Date();
  const wibToday = getWibDateParts(today);
  const autoDate = (tahun === wibToday.year && bulan === wibToday.month)
    ? today
    : endDate;

  if (totalKas > 0) {
    ledger.push({
      id: `auto-kas-${bulan}-${tahun}`,
      jenis: 'pemasukan',
      kategori: 'Kas Bulanan',
      nominal: totalKas,
      keterangan: `Akumulasi Pembayaran Kas Bulanan Santri (${bulan}/${tahun})`,
      tanggal: autoDate,
      isOtomatis: true,
      namaAdmin: 'Sistem'
    });
    totalPemasukan += totalKas;
  }

  if (totalInfaq > 0) {
    ledger.push({
      id: `auto-infaq-${bulan}-${tahun}`,
      jenis: 'pemasukan',
      kategori: 'Infaq Bulanan',
      nominal: totalInfaq,
      keterangan: `Akumulasi Pembayaran Infaq Santri (${bulan}/${tahun})`,
      tanggal: autoDate,
      isOtomatis: true,
      namaAdmin: 'Sistem'
    });
    totalPemasukan += totalInfaq;
  }

  if (totalPrivat > 0) {
    ledger.push({
      id: `auto-privat-${bulan}-${tahun}`,
      jenis: 'pemasukan',
      kategori: 'Les Privat Santri',
      nominal: totalPrivat,
      keterangan: `Akumulasi Tagihan Lunas Santri Privat (${bulan}/${tahun})`,
      tanggal: autoDate,
      isOtomatis: true,
      namaAdmin: 'Sistem'
    });
    totalPemasukan += totalPrivat;
  }

  if (totalDonasi > 0) {
    ledger.push({
      id: `auto-donasi-${bulan}-${tahun}`,
      jenis: 'pemasukan',
      kategori: 'Wakaf & Donasi',
      nominal: totalDonasi,
      keterangan: `Akumulasi Wakaf/Donasi Terverifikasi (${bulan}/${tahun})`,
      tanggal: autoDate,
      isOtomatis: true,
      namaAdmin: 'Sistem'
    });
    totalPemasukan += totalDonasi;
  }

  // 3. Pengeluaran Otomatis (Penggajian / Kafalah)
  if (kafalahRes.success && kafalahRes.data) {
    const totalKafalah = kafalahRes.data.reduce((sum, item) => sum + item.totalGaji, 0);
    if (totalKafalah > 0) {
      ledger.push({
        id: `auto-kafalah-${bulan}-${tahun}`,
        jenis: 'pengeluaran',
        kategori: 'Kafalah Guru',
        nominal: totalKafalah,
        keterangan: `Total Kafalah Guru Berdasarkan Kehadiran (${bulan}/${tahun})`,
        tanggal: autoDate,
        isOtomatis: true,
        namaAdmin: 'Sistem'
      });
      totalPengeluaran += totalKafalah;
    }
  }

  // Urutkan berdasarkan tanggal descending
  ledger.sort((a, b) => b.tanggal.getTime() - a.tanggal.getTime());

  return {
    success: true,
    data: ledger,
    totalPemasukan,
    totalPengeluaran,
    totalTitipanTabungan,
  };
}

export async function tambahTransaksiBukuKas(data: {
  jenis: 'pemasukan' | 'pengeluaran',
  kategori: string,
  nominal: number,
  keterangan: string,
  tanggal: Date
}) {
  const session = await requireAdminAction({ feature: "keuangan.buku_kas" });
  const enforcedCabang = enforceCabangFilter(session);
  const idAdmin = session.user.id;

  const nominalClean = Math.floor(Number(data.nominal));
  if (!Number.isFinite(nominalClean) || nominalClean <= 0) {
    throw new Error("Nominal transaksi harus lebih dari 0.");
  }

  await db.insert(keuanganBukuKas).values({
    id: uuidv4(),
    idCabang: enforcedCabang || null,
    jenis: data.jenis,
    kategori: data.kategori.trim() || 'Lain-lain',
    nominal: nominalClean,
    keterangan: data.keterangan,
    tanggal: data.tanggal,
    idAdmin
  });

  const kategoriClean = data.kategori.trim() || "Lain-lain";
  const labelJenis = data.jenis === "pemasukan" ? "Uang Masuk" : "Pengeluaran";
  await logAdminNotification({
    kategori: "keuangan",
    judul: `${labelJenis} Buku Kas`,
    pesan: `${labelJenis} (${kategoriClean}) sebesar Rp ${new Intl.NumberFormat("id-ID").format(nominalClean)}${data.keterangan ? ` — ${data.keterangan}` : ""}.`,
    tautan: "/admin-keuangan/buku-kas",
    idCabang: enforcedCabang || null,
  });

  revalidatePath("/admin-keuangan/buku-kas");
  revalidatePath("/admin-keuangan");
}

export async function hapusTransaksiBukuKas(id: string) {
  const session = await requireAdminAction({ feature: "keuangan.buku_kas" });
  const enforcedCabang = enforceCabangFilter(session);
  const deleted = await db
    .delete(keuanganBukuKas)
    .where(enforcedCabang ? and(eq(keuanganBukuKas.id, id), eq(keuanganBukuKas.idCabang, enforcedCabang)) : eq(keuanganBukuKas.id, id))
    .returning({
      jenis: keuanganBukuKas.jenis,
      kategori: keuanganBukuKas.kategori,
      nominal: keuanganBukuKas.nominal,
    });

  if (deleted.length > 0) {
    const item = deleted[0];
    await logAdminNotification({
      kategori: "keuangan",
      judul: "Transaksi Buku Kas Dihapus",
      pesan: `Entri ${item.jenis} (${item.kategori}) sebesar Rp ${new Intl.NumberFormat("id-ID").format(item.nominal)} telah dihapus dari Buku Kas.`,
      tautan: "/admin-keuangan/buku-kas",
      idCabang: enforcedCabang || null,
    });
  }

  revalidatePath("/admin-keuangan/buku-kas");
}
