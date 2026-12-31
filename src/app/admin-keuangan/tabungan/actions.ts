"use server";

import { db } from "@/db";
import { santri, keuanganTabungan, user } from "@/db/schema";
import { eq, and, between, desc, gte, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { enforceCabangFilter, requireAdminAction } from "@/lib/auth-guard";
import { getWibMonthBounds } from "@/lib/date";
import { logAdminNotification } from "@/lib/admin-notifications";

export async function getDataTabungan(bulan: number, tahun: number) {
  const session = await requireAdminAction({ feature: "keuangan.tabungan" });
  const enforcedCabang = enforceCabangFilter(session);
  const { start: startDate, end: endDate } = getWibMonthBounds(bulan, tahun);

  // Ambil santri aktif lembaga
  const santriList = await db.select({
    id: santri.id,
    namaLengkap: santri.namaLengkap,
    nomorInduk: santri.nomorInduk,
    saldoTabungan: santri.saldoTabungan
  }).from(santri).where(
    enforcedCabang ? and(eq(santri.statusSantri, 'aktif'), eq(santri.idCabang, enforcedCabang)) : eq(santri.statusSantri, 'aktif')
  );

  // Ambil riwayat tabungan bulan berjalan lembaga
  const historyList = await db.select({
    id: keuanganTabungan.id,
    idSantri: keuanganTabungan.idSantri,
    jenis: keuanganTabungan.jenis,
    nominal: keuanganTabungan.nominal,
    keterangan: keuanganTabungan.keterangan,
    tanggal: keuanganTabungan.tanggal,
    namaAdmin: user.name
  })
  .from(keuanganTabungan)
  .innerJoin(santri, eq(keuanganTabungan.idSantri, santri.id))
  .leftJoin(user, eq(keuanganTabungan.idAdmin, user.id))
  .where(
    enforcedCabang
      ? and(between(keuanganTabungan.tanggal, startDate, endDate), eq(santri.idCabang, enforcedCabang))
      : between(keuanganTabungan.tanggal, startDate, endDate)
  )
  .orderBy(desc(keuanganTabungan.tanggal));

  return { success: true, santri: santriList, riwayat: historyList };
}

export async function submitTransaksiTabungan(data: {
  idSantri: string,
  jenis: 'setor' | 'tarik',
  nominal: number,
  keterangan: string
}) {
  const session = await requireAdminAction({ feature: "keuangan.tabungan" });
  const idAdmin = session.user.id;

  const nominal = Math.floor(Number(data.nominal));
  if (!Number.isFinite(nominal) || nominal <= 0) {
    throw new Error("Nominal harus lebih dari 0");
  }

  let namaSantriNotif = "Santri";
  let cabangSantriNotif: string | null = null;

  // Lakukan transaksi database secara atomik
  await db.transaction(async (tx) => {
    if (data.jenis === 'tarik') {
      const debited = await tx
        .update(santri)
        .set({ saldoTabungan: sql`COALESCE(${santri.saldoTabungan}, 0) - ${nominal}` })
        .where(and(eq(santri.id, data.idSantri), gte(santri.saldoTabungan, nominal)))
        .returning({
          id: santri.id,
          namaLengkap: santri.namaLengkap,
          idCabang: santri.idCabang,
        });

      if (debited.length === 0) {
        const s = await tx.select({ saldo: santri.saldoTabungan }).from(santri).where(eq(santri.id, data.idSantri));
        if (!s[0]) throw new Error("Santri tidak ditemukan");
        throw new Error(`Saldo tidak mencukupi. Saldo saat ini: Rp ${s[0].saldo || 0}`);
      }
      namaSantriNotif = debited[0].namaLengkap;
      cabangSantriNotif = debited[0].idCabang || null;
    } else {
      const credited = await tx
        .update(santri)
        .set({ saldoTabungan: sql`COALESCE(${santri.saldoTabungan}, 0) + ${nominal}` })
        .where(eq(santri.id, data.idSantri))
        .returning({
          id: santri.id,
          namaLengkap: santri.namaLengkap,
          idCabang: santri.idCabang,
        });

      if (credited.length === 0) throw new Error("Santri tidak ditemukan");
      namaSantriNotif = credited[0].namaLengkap;
      cabangSantriNotif = credited[0].idCabang || null;
    }

    await tx.insert(keuanganTabungan).values({
      id: uuidv4(),
      idSantri: data.idSantri,
      jenis: data.jenis,
      nominal,
      keterangan: data.keterangan,
      tanggal: new Date(),
      idAdmin
    });
  });

  const aksiJudul =
    data.jenis === "setor" ? "Uang Masuk Tabungan Santri" : "Penarikan Tabungan Santri";
  const aksiLabel = data.jenis === "setor" ? "Setoran" : "Penarikan";
  await logAdminNotification({
    kategori: "keuangan",
    judul: aksiJudul,
    pesan: `${aksiLabel} tabungan ${namaSantriNotif} sebesar Rp ${new Intl.NumberFormat("id-ID").format(nominal)}${data.keterangan ? ` (${data.keterangan})` : ""}.`,
    tautan: "/admin-keuangan/tabungan",
    idCabang: cabangSantriNotif,
  });

  revalidatePath("/admin-keuangan/tabungan");
}
