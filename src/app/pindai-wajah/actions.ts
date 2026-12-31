"use server";

import { db } from "@/db";
import { santri, guru } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireKioskOrAdminAction } from "@/lib/auth-guard";

export interface FaceDescriptorRow {
  id: string;
  namaLengkap: string;
  dataVektorWajah: string | null;
}

export async function getFaces(): Promise<FaceDescriptorRow[]> {
  const { kioskIdCabang } = await requireKioskOrAdminAction();
  const [santriList, guruList] = await Promise.all([
    db.select({
      id: santri.id,
      namaLengkap: santri.namaLengkap,
      dataVektorWajah: santri.dataVektorWajah,
    }).from(santri).where(
      kioskIdCabang
        ? and(eq(santri.statusSantri, "aktif"), eq(santri.idCabang, kioskIdCabang))
        : eq(santri.statusSantri, "aktif")
    ),
    db.select({
      id: guru.id,
      namaLengkap: guru.namaLengkap,
      dataVektorWajah: guru.dataVektorWajah,
    }).from(guru).where(
      kioskIdCabang
        ? and(eq(guru.statusAktif, true), eq(guru.idCabang, kioskIdCabang))
        : eq(guru.statusAktif, true)
    ),
  ]);

  const validSantri = santriList.filter((s) => s.dataVektorWajah !== null);
  const validGuru = guruList.filter((g) => g.dataVektorWajah !== null);

  return [...validSantri, ...validGuru];
}

export async function getAllActiveForRegistration() {
  const { kioskIdCabang } = await requireKioskOrAdminAction();
  const santriList = await db.select({
    id: santri.id,
    namaLengkap: santri.namaLengkap,
    nomorInduk: santri.nomorInduk,
  }).from(santri).where(
    kioskIdCabang
      ? and(eq(santri.statusSantri, "aktif"), eq(santri.idCabang, kioskIdCabang))
      : eq(santri.statusSantri, "aktif")
  );

  return santriList;
}
