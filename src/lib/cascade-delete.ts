import { db } from "@/db";
import {
  absensi,
  absensiGuru,
  absensiPrivat,
  guru,
  halaqoh,
  jadwalPrivat,
  kafalahBonus,
  keuanganInfaq,
  keuanganKas,
  keuanganTabungan,
  keuanganTopup,
  kontrakGuru,
  logPesanManual,
  logPesanOtomatis,
  logReminder,
  mutabaahSetoran,
  notifikasiGuru,
  notifikasiPortal,
  perizinanSantri,
  pesananKebutuhan,
  poinSantri,
  riwayatPoinSantri,
  santri,
  transaksiDonasi,
} from "@/db/schema";
import { eq, inArray, sql } from "drizzle-orm";

type TransactionClient = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function getExistingTables(tx: TransactionClient, tableNames: string[]): Promise<Set<string>> {
  const res = await tx.all<{ name: string }>(
    sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (${sql.join(tableNames.map((n) => sql`${n}`), sql`, `)})`
  );
  return new Set(res.map((r) => r.name));
}

/**
 * Menghapus seluruh data terkait santri sebelum menghapus baris santri
 * agar tidak memicu foreign key constraint error.
 */
export async function deleteSantriCascade(idSantri: string): Promise<void> {
  await db.transaction(async (tx) => {
    const legacyTables = await getExistingTables(tx, [
      "raport_tahfidz_progress",
      "raport_santri",
      "santri_surah",
    ]);

    if (legacyTables.has("raport_tahfidz_progress") && legacyTables.has("raport_santri")) {
      await tx.run(
        sql`DELETE FROM raport_tahfidz_progress WHERE id_raport IN (SELECT id FROM raport_santri WHERE id_santri = ${idSantri})`
      );
    }
    if (legacyTables.has("raport_santri")) {
      await tx.run(sql`DELETE FROM raport_santri WHERE id_santri = ${idSantri}`);
    }
    if (legacyTables.has("santri_surah")) {
      await tx.run(sql`DELETE FROM santri_surah WHERE id_santri = ${idSantri}`);
    }

    await tx.delete(pesananKebutuhan).where(eq(pesananKebutuhan.idSantri, idSantri));
    await tx.delete(transaksiDonasi).where(eq(transaksiDonasi.idSantri, idSantri));
    await tx.delete(notifikasiPortal).where(eq(notifikasiPortal.idSantri, idSantri));
    await tx.delete(keuanganTopup).where(eq(keuanganTopup.idSantri, idSantri));
    await tx.delete(keuanganTabungan).where(eq(keuanganTabungan.idSantri, idSantri));
    await tx.delete(keuanganInfaq).where(eq(keuanganInfaq.idSantri, idSantri));
    await tx.delete(keuanganKas).where(eq(keuanganKas.idSantri, idSantri));
    await tx.delete(mutabaahSetoran).where(eq(mutabaahSetoran.idSantri, idSantri));
    await tx.delete(riwayatPoinSantri).where(eq(riwayatPoinSantri.idSantri, idSantri));
    await tx.delete(perizinanSantri).where(eq(perizinanSantri.idSantri, idSantri));
    await tx.delete(logPesanManual).where(eq(logPesanManual.idSantri, idSantri));
    await tx.delete(logPesanOtomatis).where(eq(logPesanOtomatis.idSantri, idSantri));
    await tx.delete(logReminder).where(eq(logReminder.idSantri, idSantri));
    await tx.delete(poinSantri).where(eq(poinSantri.idSantri, idSantri));
    await tx.delete(absensi).where(eq(absensi.idSantri, idSantri));
    await tx.delete(santri).where(eq(santri.id, idSantri));
  });
}

/**
 * Menghapus/memutuskan relasi seluruh tabel yang mereferensikan guru
 * sebelum menghapus baris guru.
 */
export async function deleteGurusCascade(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.transaction(async (tx) => {
    await tx.update(halaqoh).set({ idGuru: null }).where(inArray(halaqoh.idGuru, ids));
    await tx.update(mutabaahSetoran).set({ idGuru: null }).where(inArray(mutabaahSetoran.idGuru, ids));
    await tx.update(jadwalPrivat).set({ idGuru: null }).where(inArray(jadwalPrivat.idGuru, ids));
    await tx.update(absensiPrivat).set({ idGuru: null }).where(inArray(absensiPrivat.idGuru, ids));

    const legacyTables = await getExistingTables(tx, ["penugasan_guru"]);
    if (legacyTables.has("penugasan_guru")) {
      await tx.run(
        sql`DELETE FROM penugasan_guru WHERE id_guru IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`
      );
    }

    await tx.delete(notifikasiGuru).where(inArray(notifikasiGuru.idGuru, ids));
    await tx.delete(kafalahBonus).where(inArray(kafalahBonus.idGuru, ids));
    await tx.delete(absensiGuru).where(inArray(absensiGuru.idGuru, ids));
    await tx.delete(kontrakGuru).where(inArray(kontrakGuru.idGuru, ids));
    await tx.delete(guru).where(inArray(guru.id, ids));
  });
}

/**
 * Memutuskan relasi santri/legacy raport dan menghapus halaqoh.
 */
export async function deleteHalaqohCascade(idHalaqoh: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(santri).set({ idHalaqoh: null }).where(eq(santri.idHalaqoh, idHalaqoh));

    const legacyTables = await getExistingTables(tx, [
      "tahsin_master",
      "raport_santri",
      "penugasan_guru",
    ]);
    if (legacyTables.has("tahsin_master")) {
      await tx.run(sql`UPDATE tahsin_master SET id_halaqah = NULL WHERE id_halaqah = ${idHalaqoh}`);
    }
    if (legacyTables.has("raport_santri")) {
      await tx.run(sql`UPDATE raport_santri SET id_halaqah = NULL WHERE id_halaqah = ${idHalaqoh}`);
    }
    if (legacyTables.has("penugasan_guru")) {
      await tx.run(sql`DELETE FROM penugasan_guru WHERE id_halaqah = ${idHalaqoh}`);
    }

    await tx.delete(halaqoh).where(eq(halaqoh.id, idHalaqoh));
  });
}
