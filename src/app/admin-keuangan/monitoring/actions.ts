"use server";

import { db } from "@/db";
import { keuanganKas, keuanganInfaq, keuanganTabungan, pengaturanKeuangan, santri, user } from "@/db/schema";
import { desc, eq, and, sql } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { initKasBulananConfig } from "@/app/pengaturan/actions_keuangan";
import { enforceCabangFilter, requireAdminAction, verifyAdminDeletePassword } from "@/lib/auth-guard";
import { getWibDateParts } from "@/lib/date";
import { logAdminNotification } from "@/lib/admin-notifications";

export async function getMonitoringData() {
  const session = await requireAdminAction({ feature: "keuangan.monitoring" });
  const enforcedCabang = enforceCabangFilter(session);
  await initKasBulananConfig();
  
  // Ambil semua tagihan lembaga
  const tagihan = enforcedCabang
    ? await db.select().from(pengaturanKeuangan).where(eq(pengaturanKeuangan.idCabang, enforcedCabang)).orderBy(pengaturanKeuangan.namaPembayaran)
    : await db.select().from(pengaturanKeuangan).orderBy(pengaturanKeuangan.namaPembayaran);
  
  const dataSantri = await db.select({
    id: santri.id,
    namaLengkap: santri.namaLengkap,
    nomorInduk: santri.nomorInduk,
    statusSantri: santri.statusSantri
  }).from(santri).where(
    enforcedCabang ? and(eq(santri.statusSantri, 'aktif'), eq(santri.idCabang, enforcedCabang)) : eq(santri.statusSantri, 'aktif')
  ).orderBy(santri.namaLengkap);
  
  const wibToday = getWibDateParts();
  const currentMonth = wibToday.month;
  const currentYear = wibToday.year;
  
  const allCurrentMonthPaymentsKas = await db.select({
    nominal: keuanganKas.nominal,
    idTagihan: keuanganKas.idTagihan
  })
  .from(keuanganKas)
  .innerJoin(santri, eq(keuanganKas.idSantri, santri.id))
  .where(
    enforcedCabang
      ? and(
          eq(keuanganKas.bulan, currentMonth),
          eq(keuanganKas.tahun, currentYear),
          eq(keuanganKas.status, 'lunas'),
          eq(santri.idCabang, enforcedCabang)
        )
      : and(
          eq(keuanganKas.bulan, currentMonth),
          eq(keuanganKas.tahun, currentYear),
          eq(keuanganKas.status, 'lunas')
        )
  );

  const allCurrentMonthPaymentsInfaq = await db.select({
    nominal: keuanganInfaq.nominal,
    idTagihan: keuanganInfaq.idTagihan
  })
  .from(keuanganInfaq)
  .innerJoin(santri, eq(keuanganInfaq.idSantri, santri.id))
  .where(
    enforcedCabang
      ? and(
          eq(keuanganInfaq.bulan, currentMonth),
          eq(keuanganInfaq.tahun, currentYear),
          eq(keuanganInfaq.status, 'lunas'),
          eq(santri.idCabang, enforcedCabang)
        )
      : and(
          eq(keuanganInfaq.bulan, currentMonth),
          eq(keuanganInfaq.tahun, currentYear),
          eq(keuanganInfaq.status, 'lunas')
        )
  );

  const allCurrentMonthPayments = [...allCurrentMonthPaymentsKas, ...allCurrentMonthPaymentsInfaq];

  let totalKasBulanIni = 0;
  let totalInfaqBulanIni = 0;

  allCurrentMonthPayments.forEach(payment => {
    const t = tagihan.find(x => x.id === payment.idTagihan);
    if (t) {
      if (t.kode === 'KAS_BULANAN' || t.namaPembayaran.toLowerCase().includes('kas')) {
        totalKasBulanIni += payment.nominal;
      } else if (t.namaPembayaran.toLowerCase().includes('infaq')) {
        totalInfaqBulanIni += payment.nominal;
      }
    }
  });

  return { tagihan, dataSantri, totalKasBulanIni, totalInfaqBulanIni };
}

export async function getRiwayatSantri(idSantri: string, idTagihan: string) {
  await requireAdminAction({ feature: "keuangan.monitoring" });
  const dataKas = await db.select({
    id: keuanganKas.id,
    bulan: keuanganKas.bulan,
    tahun: keuanganKas.tahun,
    nominal: keuanganKas.nominal,
    tanggalBayar: keuanganKas.tanggalBayar,
    metodeBayar: keuanganKas.metodeBayar,
    status: keuanganKas.status,
    namaPenerima: user.name
  })
  .from(keuanganKas)
  .leftJoin(user, eq(keuanganKas.idPenerima, user.id))
  .where(
    and(
      eq(keuanganKas.idSantri, idSantri),
      eq(keuanganKas.idTagihan, idTagihan)
    )
  );

  const dataInfaq = await db.select({
    id: keuanganInfaq.id,
    bulan: keuanganInfaq.bulan,
    tahun: keuanganInfaq.tahun,
    nominal: keuanganInfaq.nominal,
    tanggalBayar: keuanganInfaq.tanggalBayar,
    metodeBayar: keuanganInfaq.metodeBayar,
    status: keuanganInfaq.status,
    namaPenerima: user.name
  })
  .from(keuanganInfaq)
  .leftJoin(user, eq(keuanganInfaq.idPenerima, user.id))
  .where(
    and(
      eq(keuanganInfaq.idSantri, idSantri),
      eq(keuanganInfaq.idTagihan, idTagihan)
    )
  );

  return [...dataKas, ...dataInfaq].sort((a, b) => {
    if (!a.tanggalBayar && !b.tanggalBayar) return 0;
    if (!a.tanggalBayar) return 1;
    if (!b.tanggalBayar) return -1;
    return b.tanggalBayar.getTime() - a.tanggalBayar.getTime();
  });
}

export async function getRekapPembayaranMassal(idTagihan: string, tahun: number) {
  await requireAdminAction({ feature: "keuangan.monitoring" });
  const dataKas = await db.select({
    id: keuanganKas.id,
    idSantri: keuanganKas.idSantri,
    bulan: keuanganKas.bulan,
    tahun: keuanganKas.tahun,
    nominal: keuanganKas.nominal,
    tanggalBayar: keuanganKas.tanggalBayar,
    metodeBayar: keuanganKas.metodeBayar,
    status: keuanganKas.status,
    namaPenerima: user.name
  })
  .from(keuanganKas)
  .leftJoin(user, eq(keuanganKas.idPenerima, user.id))
  .where(
    and(
      eq(keuanganKas.idTagihan, idTagihan),
      eq(keuanganKas.tahun, tahun)
    )
  );

  const dataInfaq = await db.select({
    id: keuanganInfaq.id,
    idSantri: keuanganInfaq.idSantri,
    bulan: keuanganInfaq.bulan,
    tahun: keuanganInfaq.tahun,
    nominal: keuanganInfaq.nominal,
    tanggalBayar: keuanganInfaq.tanggalBayar,
    metodeBayar: keuanganInfaq.metodeBayar,
    status: keuanganInfaq.status,
    namaPenerima: user.name
  })
  .from(keuanganInfaq)
  .leftJoin(user, eq(keuanganInfaq.idPenerima, user.id))
  .where(
    and(
      eq(keuanganInfaq.idTagihan, idTagihan),
      eq(keuanganInfaq.tahun, tahun)
    )
  );

  return [...dataKas, ...dataInfaq];
}

export async function getRekapPembayaranSemua(tahun: number) {
  await requireAdminAction({ feature: "keuangan.monitoring" });
  const dataKas = await db.select({
    id: keuanganKas.id,
    idSantri: keuanganKas.idSantri,
    idTagihan: keuanganKas.idTagihan,
    bulan: keuanganKas.bulan,
    tahun: keuanganKas.tahun,
    nominal: keuanganKas.nominal,
    tanggalBayar: keuanganKas.tanggalBayar,
    metodeBayar: keuanganKas.metodeBayar,
    status: keuanganKas.status,
    namaPenerima: user.name
  })
  .from(keuanganKas)
  .leftJoin(user, eq(keuanganKas.idPenerima, user.id))
  .where(
    eq(keuanganKas.tahun, tahun)
  );

  const dataInfaq = await db.select({
    id: keuanganInfaq.id,
    idSantri: keuanganInfaq.idSantri,
    idTagihan: keuanganInfaq.idTagihan,
    bulan: keuanganInfaq.bulan,
    tahun: keuanganInfaq.tahun,
    nominal: keuanganInfaq.nominal,
    tanggalBayar: keuanganInfaq.tanggalBayar,
    metodeBayar: keuanganInfaq.metodeBayar,
    status: keuanganInfaq.status,
    namaPenerima: user.name
  })
  .from(keuanganInfaq)
  .leftJoin(user, eq(keuanganInfaq.idPenerima, user.id))
  .where(
    eq(keuanganInfaq.tahun, tahun)
  );

  return [...dataKas, ...dataInfaq];
}

export async function hapusPembayaranRiwayat(
  idSantri: string,
  bulan: number,
  tahun: number,
  jenis: 'kas' | 'infaq' | 'keduanya',
  idTagihanKas?: string,
  idTagihanInfaq?: string,
  password?: string
): Promise<{ refundedNominal: number }> {
  const adminSession = await requireAdminAction({ headAdminOnly: true });
  if (!verifyAdminDeletePassword(password)) {
    throw new Error("Password salah atau ADMIN_DELETE_PASSWORD belum disetel!");
  }
  const { revalidatePath } = await import("next/cache");
  const [targetSantri] = await db
    .select({ namaLengkap: santri.namaLengkap, idCabang: santri.idCabang })
    .from(santri)
    .where(eq(santri.id, idSantri))
    .limit(1);

  let refundedNominal = 0;
  const periodeLabel = `${String(bulan).padStart(2, "0")}/${tahun}`;

  await db.transaction(async (tx) => {
    if ((jenis === 'kas' || jenis === 'keduanya') && idTagihanKas) {
      const deletedKas = await tx
        .delete(keuanganKas)
        .where(and(
          eq(keuanganKas.idSantri, idSantri),
          eq(keuanganKas.bulan, bulan),
          eq(keuanganKas.tahun, tahun),
          eq(keuanganKas.idTagihan, idTagihanKas)
        ))
        .returning({
          nominal: keuanganKas.nominal,
          metodeBayar: keuanganKas.metodeBayar,
          status: keuanganKas.status,
        });

      for (const row of deletedKas) {
        if (row.metodeBayar === 'potong_saldo' && row.status === 'lunas' && row.nominal > 0) {
          refundedNominal += row.nominal;
          await tx.insert(keuanganTabungan).values({
            id: uuidv4(),
            idSantri,
            jenis: 'setor',
            nominal: row.nominal,
            keterangan: `Refund hapus pembayaran Kas (${periodeLabel})`,
            tanggal: new Date(),
            idAdmin: adminSession.user.id,
          });
        }
      }
    }

    if ((jenis === 'infaq' || jenis === 'keduanya') && idTagihanInfaq) {
      const deletedInfaq = await tx
        .delete(keuanganInfaq)
        .where(and(
          eq(keuanganInfaq.idSantri, idSantri),
          eq(keuanganInfaq.bulan, bulan),
          eq(keuanganInfaq.tahun, tahun),
          eq(keuanganInfaq.idTagihan, idTagihanInfaq)
        ))
        .returning({
          nominal: keuanganInfaq.nominal,
          metodeBayar: keuanganInfaq.metodeBayar,
          status: keuanganInfaq.status,
        });

      for (const row of deletedInfaq) {
        if (row.metodeBayar === 'potong_saldo' && row.status === 'lunas' && row.nominal > 0) {
          refundedNominal += row.nominal;
          await tx.insert(keuanganTabungan).values({
            id: uuidv4(),
            idSantri,
            jenis: 'setor',
            nominal: row.nominal,
            keterangan: `Refund hapus pembayaran Infaq (${periodeLabel})`,
            tanggal: new Date(),
            idAdmin: adminSession.user.id,
          });
        }
      }
    }

    if (refundedNominal > 0) {
      await tx
        .update(santri)
        .set({ saldoTabungan: sql`COALESCE(${santri.saldoTabungan}, 0) + ${refundedNominal}` })
        .where(eq(santri.id, idSantri));
    }
  });

  const refundInfo =
    refundedNominal > 0
      ? ` Saldo tabungan dikembalikan sebesar Rp ${new Intl.NumberFormat("id-ID").format(refundedNominal)}.`
      : "";

  await logAdminNotification({
    kategori: "keuangan",
    judul: "Riwayat Pembayaran Dihapus",
    pesan: `Riwayat pembayaran ${jenis === "keduanya" ? "Kas & Infaq" : jenis.toUpperCase()} milik ${targetSantri?.namaLengkap || "Santri"} (${periodeLabel}) dihapus oleh admin.${refundInfo}`,
    tautan: "/admin-keuangan/monitoring",
    idCabang: targetSantri?.idCabang || null,
  });

  revalidatePath('/admin-keuangan/monitoring');
  revalidatePath('/admin-keuangan/tabungan');
  revalidatePath('/portal-ortu/keuangan');
  return { refundedNominal };
}
