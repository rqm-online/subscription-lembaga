"use server";

import { db } from "@/db";
import { guru, absensiGuru, kontrakGuru, kafalahBonus } from "@/db/schema";
import { eq, and, between } from "drizzle-orm";
import { enforceCabangFilter, getAdminSession } from "@/lib/auth-guard";
import { getWibMonthBounds } from "@/lib/date";

export async function getLaporanPenggajian(bulan: number, tahun: number) {
  const session = await getAdminSession();
  if (!session) return { success: false, message: "Unauthorized", data: [] };
  const enforcedCabang = enforceCabangFilter(session);

  const { start: startDate, end: endDate } = getWibMonthBounds(bulan, tahun);

  // Fetch guru lembaga aktif
  const allGuru = await db
    .select()
    .from(guru)
    .where(enforcedCabang ? and(eq(guru.statusAktif, true), eq(guru.idCabang, enforcedCabang)) : eq(guru.statusAktif, true));
  
  // Fetch contracts
  const allKontrak = await db.select().from(kontrakGuru);
  
  // Fetch absensi & bonus/potongan dalam rentang bulan WIB
  const [absensiList, bonusList] = await Promise.all([
    db.select().from(absensiGuru).where(
      and(
        between(absensiGuru.waktuScan, startDate, endDate),
        eq(absensiGuru.jenisAbsen, 'masuk'),
        eq(absensiGuru.isArchived, 0)
      )
    ),
    db.select().from(kafalahBonus).where(
      between(kafalahBonus.tanggalDiberikan, startDate, endDate)
    ),
  ]);

  // Map data
  const data = allGuru.map(g => {
    // Find active contract
    const kontrak = allKontrak.find(k => k.idGuru === g.id && k.statusKontrak === 'aktif');
    const satuanKafalah = kontrak ? kontrak.satuanKafalah : 0;
    
    // Calculate total hadir
    const totalHadir = absensiList.filter(a => a.idGuru === g.id && (a.statusKehadiran === 'hadir' || a.statusKehadiran === 'terlambat')).length;
    
    // Calculate gaji pokok + bonus - potongan
    const gajiPokok = totalHadir * satuanKafalah;
    const guruBonuses = bonusList.filter(b => b.idGuru === g.id);
    const totalBonus = guruBonuses
      .filter(b => b.jenis === 'bonus')
      .reduce((sum, b) => sum + b.nominal, 0);
    const totalPotongan = guruBonuses
      .filter(b => b.jenis === 'potongan')
      .reduce((sum, b) => sum + b.nominal, 0);
    const totalGaji = Math.max(0, gajiPokok + totalBonus - totalPotongan);

    return {
      idGuru: g.id,
      nip: g.nip,
      namaLengkap: g.namaLengkap,
      jabatan: kontrak ? kontrak.jabatan : '-',
      satuanKafalah,
      totalHadir,
      gajiPokok,
      totalBonus,
      totalPotongan,
      totalGaji
    };
  });

  return { success: true, data };
}
