"use server";

import { db } from "@/db";
import { keuanganTopup, santri, keuanganTabungan, keuanganKas, keuanganInfaq, templatePesan, notifikasiPortal, pengaturanKeuangan } from "@/db/schema";
import { eq, desc, and, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { enforceCabangFilter, requireAdminAction, verifyAdminDeletePassword } from "@/lib/auth-guard";
import { logAdminNotification } from "@/lib/admin-notifications";

export async function getTopupList() {
  const session = await requireAdminAction({ feature: "keuangan.topup" });
  const enforcedCabang = enforceCabangFilter(session);
  const topups = await db.select({
    id: keuanganTopup.id,
    idSantri: keuanganTopup.idSantri,
    nominal: keuanganTopup.nominal,
    buktiUrl: keuanganTopup.buktiUrl,
    status: keuanganTopup.status,
    tanggal: keuanganTopup.tanggalAjuan,
    jenisPembayaran: keuanganTopup.jenisPembayaran,
    angkaUnik: keuanganTopup.angkaUnik,
    atasNamaPengirim: keuanganTopup.atasNamaPengirim,
    jamTransfer: keuanganTopup.jamTransfer,
    bulanTarget: keuanganTopup.bulanTarget,
    tahunTarget: keuanganTopup.tahunTarget,
    namaSantri: santri.namaLengkap,
    nomorInduk: santri.nomorInduk,
  })
  .from(keuanganTopup)
  .innerJoin(santri, eq(keuanganTopup.idSantri, santri.id))
  .where(enforcedCabang ? eq(santri.idCabang, enforcedCabang) : undefined)
  .orderBy(desc(keuanganTopup.tanggalAjuan));

  return topups;
}

export async function setujuiTopup(idTopup: string, _idSantriParam?: string, _nominalParam?: number) {
  const session = await requireAdminAction({ feature: "keuangan.topup" });
  const idAdmin = session.user.id;

  let notifNamaSantri = "";
  let notifTotalNominal = 0;
  let notifCabang: string | null = null;

  await db.transaction(async (tx) => {
    const claimed = await tx
      .update(keuanganTopup)
      .set({ status: 'berhasil', idAdmin })
      .where(and(eq(keuanganTopup.id, idTopup), eq(keuanganTopup.status, 'pending')))
      .returning();

    if (claimed.length === 0) {
      throw new Error("Data top-up tidak ditemukan atau sudah diproses.");
    }

    const req = claimed[0];
    const targetSantriId = req.idSantri;

    const santriList = await tx.select().from(santri).where(eq(santri.id, targetSantriId));
    if (santriList.length === 0) throw new Error("Santri tidak ditemukan");
    const namaSantri = santriList[0].namaLengkap;
    notifNamaSantri = namaSantri;
    notifTotalNominal = req.nominal;
    notifCabang = santriList[0].idCabang || null;

    const jenisArr = req.jenisPembayaran ? req.jenisPembayaran.split(',').filter(Boolean) : [];
    let hasTabungan = false;
    let hasKas = false;
    let hasInfaq = false;
    let tabunganNominal = 0;
    let kasNominal = 0;
    let infaqNominal = 0;

    const tagihanList = await tx.select().from(pengaturanKeuangan);
    const tagihanKas = tagihanList.find(t => t.kode === 'KAS_BULANAN' || t.namaPembayaran.toLowerCase().includes('kas'));
    const tagihanInfaq = tagihanList.find(t => t.namaPembayaran.toLowerCase().includes('infaq'));

    const rawMetode = (req.metode || '').toLowerCase();
    const metodeBayarNormalized = rawMetode.includes('qris')
      ? 'qris'
      : rawMetode.includes('tunai')
        ? 'tunai'
        : rawMetode.includes('transfer') || rawMetode.includes('bank') || rawMetode.includes('va')
          ? 'transfer'
          : (rawMetode || 'transfer');

    if (jenisArr.length === 0 || (jenisArr.length === 1 && jenisArr[0] === 'tabungan')) {
      const nominalBersih = Math.max(0, Math.floor(req.nominal - (req.angkaUnik || 0)));
      if (nominalBersih > 0) {
        hasTabungan = true;
        tabunganNominal = nominalBersih;

        await tx.insert(keuanganTabungan).values({
          id: uuidv4(),
          idSantri: targetSantriId,
          jenis: 'topup',
          nominal: nominalBersih,
          keterangan: 'Top-Up Saldo',
          tanggal: new Date(),
          idAdmin,
          idTopup: idTopup
        });

        await tx
          .update(santri)
          .set({ saldoTabungan: sql`COALESCE(${santri.saldoTabungan}, 0) + ${nominalBersih}` })
          .where(eq(santri.id, targetSantriId));
      }
    } else {
      for (const p of jenisArr) {
        const parts = p.split(':');
        const tipe = parts[0];

        if (tipe === 'tabungan') {
          const nom = Math.floor(Number(parts[1]));
          if (!Number.isFinite(nom) || nom <= 0) continue;
          hasTabungan = true;
          tabunganNominal += nom;

          await tx.insert(keuanganTabungan).values({
            id: uuidv4(),
            idSantri: targetSantriId,
            jenis: 'topup',
            nominal: nom,
            keterangan: 'Top-Up Saldo (Unified)',
            tanggal: new Date(),
            idAdmin,
            idTopup: idTopup
          });

          await tx
            .update(santri)
            .set({ saldoTabungan: sql`COALESCE(${santri.saldoTabungan}, 0) + ${nom}` })
            .where(eq(santri.id, targetSantriId));
        } else if (tipe === 'kas') {
          const nom = Math.floor(Number(parts[1]));
          const dateParts = (parts[2] || '').split('-');
          const b = parseInt(dateParts[0], 10);
          const t = parseInt(dateParts[1], 10);
          if (!Number.isFinite(nom) || nom <= 0 || isNaN(b) || isNaN(t)) continue;

          // Rem anti-dobel: cegah pelunasan ganda untuk bulan/tahun yang sama
          const existingKasCond = [
            eq(keuanganKas.idSantri, targetSantriId),
            eq(keuanganKas.bulan, b),
            eq(keuanganKas.tahun, t),
            eq(keuanganKas.status, 'lunas'),
          ];
          if (tagihanKas?.id) {
            existingKasCond.push(eq(keuanganKas.idTagihan, tagihanKas.id));
          }
          const existingKas = await tx
            .select({ id: keuanganKas.id })
            .from(keuanganKas)
            .where(and(...existingKasCond))
            .limit(1);
          if (existingKas.length > 0) {
            throw new Error(`Pembayaran Kas bulan ${String(b).padStart(2, '0')}/${t} untuk ${namaSantri} sudah lunas sebelumnya.`);
          }

          hasKas = true;
          kasNominal += nom;

          await tx.insert(keuanganKas).values({
            id: uuidv4(),
            idSantri: targetSantriId,
            jenis: tipe,
            bulan: b,
            tahun: t,
            nominal: nom,
            status: 'lunas',
            tanggalBayar: new Date(),
            idPenerima: idAdmin,
            metodeBayar: metodeBayarNormalized,
            idTopup: idTopup,
            idTagihan: tagihanKas?.id || null
          });
        } else if (tipe === 'infaq') {
          const nom = Math.floor(Number(parts[1]));
          const dateParts = (parts[2] || '').split('-');
          const b = parseInt(dateParts[0], 10);
          const t = parseInt(dateParts[1], 10);
          if (!Number.isFinite(nom) || nom <= 0 || isNaN(b) || isNaN(t)) continue;

          // Rem anti-dobel: cegah pelunasan ganda untuk bulan/tahun yang sama
          const existingInfaqCond = [
            eq(keuanganInfaq.idSantri, targetSantriId),
            eq(keuanganInfaq.bulan, b),
            eq(keuanganInfaq.tahun, t),
            eq(keuanganInfaq.status, 'lunas'),
          ];
          if (tagihanInfaq?.id) {
            existingInfaqCond.push(eq(keuanganInfaq.idTagihan, tagihanInfaq.id));
          }
          const existingInfaq = await tx
            .select({ id: keuanganInfaq.id })
            .from(keuanganInfaq)
            .where(and(...existingInfaqCond))
            .limit(1);
          if (existingInfaq.length > 0) {
            throw new Error(`Pembayaran Infaq bulan ${String(b).padStart(2, '0')}/${t} untuk ${namaSantri} sudah lunas sebelumnya.`);
          }

          hasInfaq = true;
          infaqNominal += nom;

          await tx.insert(keuanganInfaq).values({
            id: uuidv4(),
            idSantri: targetSantriId,
            jenis: tipe,
            bulan: b,
            tahun: t,
            nominal: nom,
            status: 'lunas',
            tanggalBayar: new Date(),
            idPenerima: idAdmin,
            metodeBayar: metodeBayarNormalized,
            idTopup: idTopup,
            idTagihan: tagihanInfaq?.id || null
          });
        }
      }
    }

    const templates = await tx.select().from(templatePesan).where(eq(templatePesan.isAktif, true));
    const formatRupiah = (nom: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' }).format(nom);

    const currentSantriData = await tx.select({ saldo: santri.saldoTabungan }).from(santri).where(eq(santri.id, targetSantriId));
    const newSaldo = currentSantriData[0]?.saldo || 0;

    const sendNotif = async (jenisTemplate: string, nominalNotif: number) => {
      const tmpl = templates.find(t => t.jenisPesan === jenisTemplate);
      if (tmpl) {
        const msg = tmpl.isiPesan
          .replace(/\[NAMA_SANTRI\]/g, namaSantri)
          .replace(/\[NOMINAL\]/g, formatRupiah(nominalNotif))
          .replace(/\[SALDO_AKHIR\]/g, formatRupiah(newSaldo));

        await tx.insert(notifikasiPortal).values({
          id: uuidv4(),
          idSantri: targetSantriId,
          judul: 'Persetujuan Pembayaran',
          isi: msg,
          jenis: 'pembayaran',
          isRead: false,
          tanggal: new Date()
        });
      }
    };

    if (hasTabungan) {
      await sendNotif('topup_tabungan_approve', tabunganNominal);
    }

    if (hasKas && hasInfaq) {
      await sendNotif('infaq_kas_approve', kasNominal + infaqNominal);
    } else if (hasKas) {
      await sendNotif('kas_saja_approve', kasNominal);
    } else if (hasInfaq) {
      await sendNotif('infaq_saja_approve', infaqNominal);
    }
  });

  await logAdminNotification({
    kategori: "keuangan",
    judul: "Uang Masuk Top-Up / Pembayaran Disetujui",
    pesan: `Uang masuk dari ${notifNamaSantri} sebesar Rp ${new Intl.NumberFormat("id-ID").format(notifTotalNominal)} telah diverifikasi.`,
    tautan: "/admin-keuangan/top-up",
    idCabang: notifCabang,
  });

  revalidatePath("/admin-keuangan/top-up");
  revalidatePath("/portal-ortu");
  revalidatePath("/admin-keuangan");
}

export async function tolakTopup(idTopup: string) {
  const session = await auth.api.getSession({ headers: await headers() });
  const idAdmin = session?.user?.id;

  if (!idAdmin) throw new Error("Unauthorized");

  const rejected = await db
    .update(keuanganTopup)
    .set({ status: 'gagal', idAdmin })
    .where(and(eq(keuanganTopup.id, idTopup), eq(keuanganTopup.status, 'pending')))
    .returning({ id: keuanganTopup.id, nominal: keuanganTopup.nominal });

  if (rejected.length > 0) {
    await logAdminNotification({
      kategori: "keuangan",
      judul: "Ajuan Top-Up / Pembayaran Ditolak",
      pesan: `Ajuan pembayaran sebesar Rp ${new Intl.NumberFormat("id-ID").format(rejected[0].nominal)} ditandai gagal/ditolak.`,
      tautan: "/admin-keuangan/top-up",
    });
  }

  revalidatePath("/admin-keuangan/top-up");
}

export async function hapusTopup(idTopup: string, password?: string) {
  await requireAdminAction({ headAdminOnly: true });
  if (!verifyAdminDeletePassword(password)) {
    throw new Error("Password hapus salah atau ADMIN_DELETE_PASSWORD belum disetel!");
  }

  // Jalankan revert saldo dan penghapusan seluruh data terkait secara atomik
  await db.transaction(async (tx) => {
    const reqTopupList = await tx
      .select()
      .from(keuanganTopup)
      .where(eq(keuanganTopup.id, idTopup));

    if (reqTopupList.length === 0) {
      throw new Error("Data top-up tidak ditemukan.");
    }

    const req = reqTopupList[0];
    if (req.status === 'berhasil') {
      const tabungans = await tx
        .select({ jenis: keuanganTabungan.jenis, nominal: keuanganTabungan.nominal })
        .from(keuanganTabungan)
        .where(eq(keuanganTabungan.idTopup, idTopup));

      let totalTabunganToRevert = 0;
      for (const t of tabungans) {
        if (t.jenis === 'topup' || t.jenis === 'setor') {
          totalTabunganToRevert += t.nominal;
        }
      }

      if (totalTabunganToRevert > 0) {
        await tx
          .update(santri)
          .set({
            saldoTabungan: sql`MAX(0, COALESCE(${santri.saldoTabungan}, 0) - ${totalTabunganToRevert})`,
          })
          .where(eq(santri.id, req.idSantri));
      }
    }

    await tx.delete(keuanganTabungan).where(eq(keuanganTabungan.idTopup, idTopup));
    await tx.delete(keuanganKas).where(eq(keuanganKas.idTopup, idTopup));
    await tx.delete(keuanganInfaq).where(eq(keuanganInfaq.idTopup, idTopup));
    await tx.delete(keuanganTopup).where(eq(keuanganTopup.id, idTopup));
  });

  revalidatePath("/admin-keuangan/top-up");
  revalidatePath("/portal-ortu");
  revalidatePath("/admin-keuangan");
}

export async function getPendingTopupCount() {
  const session = await requireAdminAction({ feature: "keuangan.topup" });
  const enforcedCabang = enforceCabangFilter(session);
  const result = enforcedCabang
    ? await db
        .select({ id: keuanganTopup.id })
        .from(keuanganTopup)
        .innerJoin(santri, eq(keuanganTopup.idSantri, santri.id))
        .where(and(eq(keuanganTopup.status, 'pending'), eq(santri.idCabang, enforcedCabang)))
    : await db.select({ id: keuanganTopup.id }).from(keuanganTopup).where(eq(keuanganTopup.status, 'pending'));
  return result.length;
}

