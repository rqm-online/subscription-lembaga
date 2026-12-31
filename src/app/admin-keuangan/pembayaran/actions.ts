"use server";

import { db } from "@/db";
import { santri, keuanganKas, keuanganInfaq, keuanganTabungan, pengaturanKeuangan } from "@/db/schema";
import { eq, like, or, and, gte, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { initKasBulananConfig } from "@/app/pengaturan/actions_keuangan";
import { enforceCabangFilter, requireAdminAction } from "@/lib/auth-guard";
import { logAdminNotification } from "@/lib/admin-notifications";

export async function getPengaturanTagihan() {
  const session = await requireAdminAction({ feature: "keuangan.pembayaran" });
  const enforcedCabang = enforceCabangFilter(session);
  await initKasBulananConfig();
  return enforcedCabang
    ? await db.select().from(pengaturanKeuangan).where(eq(pengaturanKeuangan.idCabang, enforcedCabang)).orderBy(pengaturanKeuangan.namaPembayaran)
    : await db.select().from(pengaturanKeuangan).orderBy(pengaturanKeuangan.namaPembayaran);
}

export async function getAllSantriForPayment() {
  const session = await requireAdminAction({ feature: "keuangan.pembayaran" });
  const enforcedCabang = enforceCabangFilter(session);
  return await db.select({
    id: santri.id,
    namaLengkap: santri.namaLengkap,
    nomorInduk: santri.nomorInduk,
    idKeluarga: santri.idKeluarga,
    adaSaudara: santri.adaSaudara,
    saldoTabungan: santri.saldoTabungan
  })
  .from(santri)
  .where(
    enforcedCabang ? and(eq(santri.statusSantri, 'aktif'), eq(santri.idCabang, enforcedCabang)) : eq(santri.statusSantri, 'aktif')
  )
  .orderBy(santri.namaLengkap);
}

export async function searchSantriForPayment(query: string) {
  const session = await requireAdminAction({ feature: "keuangan.pembayaran" });
  const enforcedCabang = enforceCabangFilter(session);
  if (!query || query.length < 2) return [];
  
  const matchCond = or(
    like(santri.namaLengkap, `%${query}%`),
    like(santri.nomorInduk, `%${query}%`),
    like(santri.kodeQr, `%${query}%`)
  );
  const results = await db.select({
    id: santri.id,
    namaLengkap: santri.namaLengkap,
    nomorInduk: santri.nomorInduk,
    idKeluarga: santri.idKeluarga,
    adaSaudara: santri.adaSaudara,
    saldoTabungan: santri.saldoTabungan
  })
  .from(santri)
  .where(enforcedCabang ? and(matchCond, eq(santri.idCabang, enforcedCabang)) : matchCond)
  .limit(10);
  
  return results;
}

export async function getSantriByKeluarga(idKeluarga: string) {
  await requireAdminAction({ feature: "keuangan.pembayaran" });
  return await db.select({
    id: santri.id,
    namaLengkap: santri.namaLengkap,
    saldoTabungan: santri.saldoTabungan
  }).from(santri).where(eq(santri.idKeluarga, idKeluarga));
}

export async function prosesPembayaran(data: {
  santriIds: string[];
  idTagihan: string; // ID dari pengaturanKeuangan
  metodeBayar: 'tunai' | 'potong_saldo' | 'transfer' | 'qris';
  bulan: number;
  tahun: number;
  nominalPerSantri: number;
}) {
  const session = await requireAdminAction({ feature: "keuangan.pembayaran" });
  const idAdmin = session.user.id;

  const { santriIds, idTagihan, metodeBayar, bulan, tahun, nominalPerSantri } = data;

  if (!santriIds || santriIds.length === 0) throw new Error("Pilih minimal 1 santri.");
  if (!Number.isInteger(bulan) || bulan < 1 || bulan > 12 || !Number.isInteger(tahun) || tahun < 2000) {
    throw new Error("Bulan atau tahun pembayaran tidak valid.");
  }
  const cleanNominalPerSantri = nominalPerSantri ? Math.floor(Number(nominalPerSantri)) : 0;
  if (!Number.isFinite(cleanNominalPerSantri) || cleanNominalPerSantri < 0) {
    throw new Error("Nominal per santri tidak valid.");
  }

  // Fetch tagihan info
  const tagihan = await db.select().from(pengaturanKeuangan).where(eq(pengaturanKeuangan.id, idTagihan));
  if (tagihan.length === 0) throw new Error("Jenis tagihan tidak valid.");
  
  const jenisTagihan = tagihan[0].namaPembayaran;
  const kodeTagihan = tagihan[0].kode || '';
  const nominalDefault = tagihan[0].nominalDefault || 0;
  const nominalSaudara = tagihan[0].nominalSaudara || 0;
  const isInfaq = kodeTagihan.startsWith('INFAQ_BULANAN') || jenisTagihan.toLowerCase().includes('infaq');

  let totalNominalDibayar = 0;
  let lastSantriNama = "";
  let singleCabang: string | null = null;

  // Record transactions atomically
  await db.transaction(async (tx) => {
    for (const targetId of santriIds) {
      const [s] = await tx.select().from(santri).where(eq(santri.id, targetId));
      if (!s) throw new Error("Salah satu santri tidak ditemukan.");
      lastSantriNama = s.namaLengkap;
      if (santriIds.length === 1) {
        singleCabang = s.idCabang || null;
      }

      const nominalTagihan = cleanNominalPerSantri > 0 
        ? cleanNominalPerSantri 
        : ((s.idKeluarga || s.adaSaudara) && nominalSaudara > 0 ? nominalSaudara : nominalDefault);

      if (!Number.isFinite(nominalTagihan) || nominalTagihan <= 0) {
        throw new Error(`Nominal tagihan untuk ${s.namaLengkap} harus lebih dari 0.`);
      }

      // Cegah pembayaran ganda pada bulan/tahun/tagihan yang sama
      if (isInfaq) {
        const existing = await tx
          .select({ id: keuanganInfaq.id })
          .from(keuanganInfaq)
          .where(and(
            eq(keuanganInfaq.idSantri, s.id),
            eq(keuanganInfaq.idTagihan, data.idTagihan),
            eq(keuanganInfaq.bulan, bulan),
            eq(keuanganInfaq.tahun, tahun),
            eq(keuanganInfaq.status, 'lunas')
          ))
          .limit(1);
        if (existing.length > 0) {
          throw new Error(`Pembayaran ${jenisTagihan} bulan ${bulan}/${tahun} untuk ${s.namaLengkap} sudah lunas.`);
        }
      } else {
        const existing = await tx
          .select({ id: keuanganKas.id })
          .from(keuanganKas)
          .where(and(
            eq(keuanganKas.idSantri, s.id),
            eq(keuanganKas.idTagihan, data.idTagihan),
            eq(keuanganKas.bulan, bulan),
            eq(keuanganKas.tahun, tahun),
            eq(keuanganKas.status, 'lunas')
          ))
          .limit(1);
        if (existing.length > 0) {
          throw new Error(`Pembayaran ${jenisTagihan} bulan ${bulan}/${tahun} untuk ${s.namaLengkap} sudah lunas.`);
        }
      }

      if (metodeBayar === 'potong_saldo') {
        const debited = await tx
          .update(santri)
          .set({ saldoTabungan: sql`COALESCE(${santri.saldoTabungan}, 0) - ${nominalTagihan}` })
          .where(and(eq(santri.id, s.id), gte(santri.saldoTabungan, nominalTagihan)))
          .returning({ id: santri.id });

        if (debited.length === 0) {
          throw new Error(`Saldo santri ${s.namaLengkap} tidak mencukupi. Saldo saat ini: Rp ${(s.saldoTabungan || 0).toLocaleString('id-ID')}, Tagihan: Rp ${nominalTagihan.toLocaleString('id-ID')}`);
        }

        await tx.insert(keuanganTabungan).values({
          id: uuidv4(),
          idSantri: s.id,
          jenis: 'tarik',
          nominal: nominalTagihan,
          keterangan: `Pembayaran ${jenisTagihan} (${bulan}/${tahun})`,
          tanggal: new Date(),
          idAdmin
        });
      }

      if (isInfaq) {
        await tx.insert(keuanganInfaq).values({
          id: uuidv4(),
          idSantri: s.id,
          idTagihan: data.idTagihan,
          jenis: 'infaq',
          metodeBayar: data.metodeBayar,
          bulan,
          tahun,
          nominal: nominalTagihan,
          tanggalBayar: new Date(),
          status: 'lunas',
          idPenerima: idAdmin
        });
      } else {
        await tx.insert(keuanganKas).values({
          id: uuidv4(),
          idSantri: s.id,
          idTagihan: data.idTagihan,
          jenis: 'kas',
          metodeBayar: data.metodeBayar,
          bulan,
          tahun,
          nominal: nominalTagihan,
          tanggalBayar: new Date(),
          status: 'lunas',
          idPenerima: idAdmin
        });
      }

      totalNominalDibayar += nominalTagihan;
    }
  });

  const targetText =
    santriIds.length === 1 ? lastSantriNama : `${santriIds.length} santri`;
  await logAdminNotification({
    kategori: "keuangan",
    judul: `Uang Masuk ${jenisTagihan}`,
    pesan: `Uang masuk dari ${targetText} untuk ${jenisTagihan} (${String(bulan).padStart(2, "0")}/${tahun}) sebesar Rp ${new Intl.NumberFormat("id-ID").format(totalNominalDibayar)} via ${metodeBayar}.`,
    tautan: "/admin-keuangan/pembayaran",
    idCabang: singleCabang,
  });

  revalidatePath("/admin-keuangan/pembayaran");
  revalidatePath("/admin-keuangan");
  revalidatePath("/portal-ortu/keuangan");
  
  return { success: true };
}
