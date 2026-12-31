"use server";

import { db } from "@/db";
import { santriPrivat, keuanganPrivat } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { enforceCabangFilter, requireAdminAction } from "@/lib/auth-guard";
import { getWibMonthBounds } from "@/lib/date";
import { logAdminNotification } from "@/lib/admin-notifications";

export async function generateTagihanBulanan(bulan: number, tahun: number) {
  const session = await requireAdminAction({ feature: "keuangan.privat" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    const aktifSantri = await db
      .select()
      .from(santriPrivat)
      .where(
        enforcedCabang
          ? and(eq(santriPrivat.statusSantri, 'aktif'), eq(santriPrivat.idCabang, enforcedCabang))
          : eq(santriPrivat.statusSantri, 'aktif')
      );
    
    // Ambil data absensi sebulan penuh (WIB) untuk semua santri privat
    const { start: startDate, end: endDate } = getWibMonthBounds(bulan, tahun);
    
    // We import absensiPrivat dynamically to ensure it's in scope if not imported
    const { absensiPrivat } = await import('@/db/schema');
    const { gte, lte } = await import('drizzle-orm');
    
    const absensiBulanIni = await db.select().from(absensiPrivat).where(
      and(
        gte(absensiPrivat.waktuSesi, startDate),
        lte(absensiPrivat.waktuSesi, endDate),
        eq(absensiPrivat.statusKehadiran, 'hadir')
      )
    );
    
    let tagihanDibuat = 0;
    
    for (const s of aktifSantri) {
      let tagihan = 0;
      
      if (s.jenisTagihan === 'per_pertemuan') {
        const totalHadir = absensiBulanIni.filter(a => a.idSantriPrivat === s.id).length;
        if (totalHadir === 0 || s.tarifPerPertemuan <= 0) continue; // Jangan generate jika tidak pernah hadir
        tagihan = totalHadir * s.tarifPerPertemuan;
      } else {
        if (s.nominalTagihanBulanan <= 0) continue;
        tagihan = s.nominalTagihanBulanan;
      }
      
      const [existing] = await db.select().from(keuanganPrivat).where(
        and(
          eq(keuanganPrivat.idSantriPrivat, s.id),
          eq(keuanganPrivat.bulan, bulan),
          eq(keuanganPrivat.tahun, tahun)
        )
      );
      
      if (!existing) {
        await db.insert(keuanganPrivat).values({
          id: uuidv4(),
          idSantriPrivat: s.id,
          bulan,
          tahun,
          nominalTagihan: tagihan,
          status: 'belum_lunas'
        });
        tagihanDibuat++;
      }
    }
    
    if (tagihanDibuat > 0) {
      await logAdminNotification({
        kategori: "keuangan",
        judul: "Tagihan Privat Diterbitkan",
        pesan: `${tagihanDibuat} tagihan baru kelas privat periode ${String(bulan).padStart(2, "0")}/${tahun} telah dibuat.`,
        tautan: "/admin-keuangan/privat",
        idCabang: enforcedCabang || null,
      });
    }

    revalidatePath("/admin-keuangan/privat");
    return { success: true, message: `${tagihanDibuat} tagihan berhasil di-generate.` };
  } catch (error: unknown) {
    return { success: false, message: error instanceof Error ? error.message : "Gagal generate tagihan" };
  }
}

export async function bayarTagihan(idTagihan: string) {
  await requireAdminAction({ feature: "keuangan.privat" });
  try {
    const updated = await db.update(keuanganPrivat)
      .set({ status: 'lunas', tanggalLunas: new Date() })
      .where(eq(keuanganPrivat.id, idTagihan))
      .returning({
        bulan: keuanganPrivat.bulan,
        tahun: keuanganPrivat.tahun,
        nominalTagihan: keuanganPrivat.nominalTagihan,
      });

    if (updated.length > 0) {
      const t = updated[0];
      await logAdminNotification({
        kategori: "keuangan",
        judul: "Uang Masuk Tagihan Privat",
        pesan: `Uang masuk pelunasan kelas privat periode ${String(t.bulan).padStart(2, "0")}/${t.tahun} sebesar Rp ${new Intl.NumberFormat("id-ID").format(t.nominalTagihan)}.`,
        tautan: "/admin-keuangan/privat",
      });
    }

    revalidatePath("/admin-keuangan/privat");
    revalidatePath("/admin-keuangan/buku-kas");
    return { success: true, message: "Tagihan berhasil dilunasi." };
  } catch (error: unknown) {
    return { success: false, message: error instanceof Error ? error.message : "Gagal melunasi tagihan" };
  }
}

export async function batalkanPembayaran(idTagihan: string) {
  await requireAdminAction({ feature: "keuangan.privat" });
  try {
    const updated = await db.update(keuanganPrivat)
      .set({ status: 'belum_lunas', tanggalLunas: null })
      .where(eq(keuanganPrivat.id, idTagihan))
      .returning({
        bulan: keuanganPrivat.bulan,
        tahun: keuanganPrivat.tahun,
        nominalTagihan: keuanganPrivat.nominalTagihan,
      });

    if (updated.length > 0) {
      const t = updated[0];
      await logAdminNotification({
        kategori: "keuangan",
        judul: "Pembayaran Privat Dibatalkan",
        pesan: `Status lunas tagihan privat periode ${String(t.bulan).padStart(2, "0")}/${t.tahun} (Rp ${new Intl.NumberFormat("id-ID").format(t.nominalTagihan)}) dibatalkan.`,
        tautan: "/admin-keuangan/privat",
      });
    }

    revalidatePath("/admin-keuangan/privat");
    revalidatePath("/admin-keuangan/buku-kas");
    return { success: true, message: "Pembayaran berhasil dibatalkan." };
  } catch (error: unknown) {
    return { success: false, message: error instanceof Error ? error.message : "Gagal membatalkan pembayaran" };
  }
}
