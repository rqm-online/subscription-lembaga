"use server";

import { db } from "@/db";
import { absensi, santri } from "@/db/schema";
import { desc, eq, gte, and, lte, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { enforceCabangFilter, requireAdminAction, verifyAdminDeletePassword } from "@/lib/auth-guard";
import { getWibDateParts, addWibDays, getWibDayOfWeek, getWibMonthBounds } from "@/lib/date";

export type AlpaData = {
  id: string;
  waktuScan: Date;
  statusKehadiran: string;
  santri: {
    id: string;
    namaLengkap: string;
    nomorInduk: string;
  };
};

export async function getLaporanAlpa(period: string = "semua"): Promise<AlpaData[]> {
  const session = await requireAdminAction({ feature: "laporan.alpa" });
  const enforcedCabang = enforceCabangFilter(session);
  const now = new Date();
  let startDate: Date | undefined;
  let endDate: Date | undefined;

  // Helper: buat Date WIB dari string YYYY-MM-DD
  const wibStart = (dateStr: string) => new Date(`${dateStr}T00:00:00.000+07:00`);
  const wibEnd = (dateStr: string) => new Date(`${dateStr}T23:59:59.999+07:00`);

  // Dapatkan tanggal hari ini di WIB tanpa double-shift UTC
  const wibToday = getWibDateParts(now);
  const todayStr = wibToday.isoDateString;
  const pad = (n: number) => String(n).padStart(2, '0');

  switch (period) {
    case 'hari_ini': {
      startDate = wibStart(todayStr);
      endDate = wibEnd(todayStr);
      break;
    }
    case 'kemarin': {
      const yStr = addWibDays(todayStr, -1);
      startDate = wibStart(yStr);
      endDate = wibEnd(yStr);
      break;
    }
    case 'minggu_ini': {
      const day = getWibDayOfWeek(todayStr);
      const mondayOffset = day === 0 ? -6 : 1 - day;
      const monStr = addWibDays(todayStr, mondayOffset);
      const sunStr = addWibDays(monStr, 6);
      startDate = wibStart(monStr);
      endDate = wibEnd(sunStr);
      break;
    }
    case 'bulan_ini': {
      const bounds = getWibMonthBounds(wibToday.month, wibToday.year);
      startDate = bounds.start;
      endDate = bounds.end;
      break;
    }
    case 'triwulan': {
      const q = Math.floor((wibToday.month - 1) / 3);
      const startM = q * 3 + 1;
      const endM = startM + 2;
      startDate = getWibMonthBounds(startM, wibToday.year).start;
      endDate = getWibMonthBounds(endM, wibToday.year).end;
      break;
    }
    case 'semester': {
      const s = Math.floor((wibToday.month - 1) / 6);
      const startM = s * 6 + 1;
      const endM = startM + 5;
      startDate = getWibMonthBounds(startM, wibToday.year).start;
      endDate = getWibMonthBounds(endM, wibToday.year).end;
      break;
    }
    case 'tahun_ini': {
      startDate = wibStart(`${wibToday.year}-01-01`);
      endDate = wibEnd(`${wibToday.year}-12-31`);
      break;
    }
    default:
      break;
  }

  const conditions = [eq(absensi.statusKehadiran, 'alpa'), eq(absensi.isArchived, 0)];
  if (enforcedCabang) {
    conditions.push(eq(santri.idCabang, enforcedCabang));
  }
  
  if (startDate && endDate) {
    conditions.push(gte(absensi.waktuScan, startDate));
    conditions.push(lte(absensi.waktuScan, endDate));
  }

  const query = db
    .select({
      id: absensi.id,
      waktuScan: absensi.waktuScan,
      statusKehadiran: absensi.statusKehadiran,
      santri: {
        id: santri.id,
        namaLengkap: santri.namaLengkap,
        nomorInduk: santri.nomorInduk,
      }
    })
    .from(absensi)
    .innerJoin(santri, eq(absensi.idSantri, santri.id))
    .where(and(...conditions));

  const data = await query.orderBy(desc(absensi.waktuScan));
  return data;
}

export async function resetLaporanAlpa(password: string): Promise<{success: boolean, message: string}> {
  await requireAdminAction({ headAdminOnly: true });
  if (!verifyAdminDeletePassword(password)) return { success: false, message: 'Password salah atau ADMIN_DELETE_PASSWORD belum disetel!' };
  try {
    await db.delete(absensi).where(eq(absensi.statusKehadiran, 'alpa'));
    revalidatePath('/laporan-absensi/alpa');
    return { success: true, message: 'Berhasil mereset laporan alpa' };
  } catch (error) {
    return { success: false, message: 'Terjadi kesalahan sistem' };
  }
}

export async function deleteLaporanAlpa(ids: string[]): Promise<{success: boolean, message: string}> {
  const session = await requireAdminAction({ feature: "laporan.alpa" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    if (!ids || ids.length === 0) return { success: false, message: 'Tidak ada data yang dipilih' };
    
    let targetIds = ids;
    if (enforcedCabang) {
      const allowedRows = await db
        .select({ id: absensi.id })
        .from(absensi)
        .innerJoin(santri, eq(absensi.idSantri, santri.id))
        .where(
          and(
            eq(absensi.statusKehadiran, "alpa"),
            inArray(absensi.id, ids),
            eq(santri.idCabang, enforcedCabang)
          )
        );
      targetIds = allowedRows.map((r) => r.id);
      if (targetIds.length === 0) {
        return { success: false, message: "Tidak ada data alpa lembaga Anda yang dipilih." };
      }
    }

    await db.delete(absensi).where(
      and(
        eq(absensi.statusKehadiran, 'alpa'),
        inArray(absensi.id, targetIds)
      )
    );

    revalidatePath('/laporan-absensi/alpa');
    return { success: true, message: `Berhasil menghapus ${targetIds.length} data laporan alpa.` };
  } catch (error: any) {
    console.error(error);
    return { success: false, message: 'Terjadi kesalahan sistem: ' + error.message };
  }
}
