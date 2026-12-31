"use server";

import { db } from "@/db";
import { cabang, pengaturanKeuangan } from "@/db/schema";
import { and, eq, like } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { enforceCabangFilter, isHeadAdmin, requireAdminAction } from "@/lib/auth-guard";
import { isFeatureLocked } from "@/lib/features";
import { getTenantById } from "@/lib/tenant";
import { validateAndExtractQrisInfo } from "@/lib/qris";

export async function getPengaturanKeuangan() {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  return enforcedCabang
    ? await db
        .select()
        .from(pengaturanKeuangan)
        .where(eq(pengaturanKeuangan.idCabang, enforcedCabang))
        .orderBy(pengaturanKeuangan.namaPembayaran)
    : await db.select().from(pengaturanKeuangan).orderBy(pengaturanKeuangan.namaPembayaran);
}

export async function initKasBulananConfig() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  try {
    const kasExists = enforcedCabang
      ? await db
          .select()
          .from(pengaturanKeuangan)
          .where(and(eq(pengaturanKeuangan.idCabang, enforcedCabang), like(pengaturanKeuangan.kode, "KAS_BULANAN%")))
      : await db
          .select()
          .from(pengaturanKeuangan)
          .where(like(pengaturanKeuangan.kode, "KAS_BULANAN%"));

    if (kasExists.length === 0) {
      const kasKode = enforcedCabang ? `KAS_BULANAN_${enforcedCabang.slice(0, 8)}` : "KAS_BULANAN";
      await db.insert(pengaturanKeuangan).values({
        id: uuidv4(),
        idCabang: enforcedCabang || null,
        kode: kasKode,
        namaPembayaran: "Kas Bulanan",
        nominalDefault: 10000,
        nominalSaudara: 5000,
        diperbaruiPada: new Date(),
      });
    }

    const infaqExists = enforcedCabang
      ? await db
          .select()
          .from(pengaturanKeuangan)
          .where(and(eq(pengaturanKeuangan.idCabang, enforcedCabang), like(pengaturanKeuangan.kode, "INFAQ_BULANAN%")))
      : await db
          .select()
          .from(pengaturanKeuangan)
          .where(like(pengaturanKeuangan.kode, "INFAQ_BULANAN%"));

    if (infaqExists.length === 0) {
      const infaqKode = enforcedCabang ? `INFAQ_BULANAN_${enforcedCabang.slice(0, 8)}` : "INFAQ_BULANAN";
      await db.insert(pengaturanKeuangan).values({
        id: uuidv4(),
        idCabang: enforcedCabang || null,
        kode: infaqKode,
        namaPembayaran: "Infaq Bulanan",
        nominalDefault: 100000,
        nominalSaudara: 50000,
        diperbaruiPada: new Date(),
      });
    }
  } catch (e) {
    console.log("Kas Bulanan already initialized or race condition", e);
  }
}

export async function createPengaturan(data: {
  namaPembayaran: string;
  nominalDefault: number;
  nominalSaudara: number;
  mulaiBulan?: number | null;
  mulaiTahun?: number | null;
}) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  const mulaiBulan = data.mulaiBulan && data.mulaiBulan >= 1 && data.mulaiBulan <= 12 ? Math.floor(data.mulaiBulan) : null;
  const mulaiTahun = data.mulaiTahun && data.mulaiTahun >= 2020 ? Math.floor(data.mulaiTahun) : null;
  await db.insert(pengaturanKeuangan).values({
    id: uuidv4(),
    idCabang: enforcedCabang || null,
    namaPembayaran: data.namaPembayaran,
    nominalDefault: data.nominalDefault,
    nominalSaudara: data.nominalSaudara,
    mulaiBulan,
    mulaiTahun,
    diperbaruiPada: new Date(),
  });
  revalidatePath("/pengaturan");
  revalidatePath("/portal-ortu/keuangan");
  return { success: true };
}

export async function updatePengaturan(
  id: string,
  data: {
    namaPembayaran: string;
    nominalDefault: number;
    nominalSaudara: number;
    mulaiBulan?: number | null;
    mulaiTahun?: number | null;
  }
) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  const mulaiBulan = data.mulaiBulan && data.mulaiBulan >= 1 && data.mulaiBulan <= 12 ? Math.floor(data.mulaiBulan) : null;
  const mulaiTahun = data.mulaiTahun && data.mulaiTahun >= 2020 ? Math.floor(data.mulaiTahun) : null;
  await db
    .update(pengaturanKeuangan)
    .set({
      namaPembayaran: data.namaPembayaran,
      nominalDefault: data.nominalDefault,
      nominalSaudara: data.nominalSaudara,
      mulaiBulan,
      mulaiTahun,
      diperbaruiPada: new Date(),
    })
    .where(
      enforcedCabang
        ? and(eq(pengaturanKeuangan.id, id), eq(pengaturanKeuangan.idCabang, enforcedCabang))
        : eq(pengaturanKeuangan.id, id)
    );

  revalidatePath("/pengaturan");
  revalidatePath("/admin-keuangan/pembayaran");
  revalidatePath("/admin-keuangan");
  revalidatePath("/portal-ortu/keuangan");
  return { success: true };
}

export async function deletePengaturan(id: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  const conf = await db
    .select()
    .from(pengaturanKeuangan)
    .where(
      enforcedCabang
        ? and(eq(pengaturanKeuangan.id, id), eq(pengaturanKeuangan.idCabang, enforcedCabang))
        : eq(pengaturanKeuangan.id, id)
    );
  if (
    conf.length > 0 &&
    conf[0].kode &&
    (conf[0].kode.startsWith("KAS_BULANAN") || conf[0].kode.startsWith("INFAQ_BULANAN"))
  ) {
    throw new Error("Tidak dapat menghapus konfigurasi sistem bawaan.");
  }

  await db
    .delete(pengaturanKeuangan)
    .where(
      enforcedCabang
        ? and(eq(pengaturanKeuangan.id, id), eq(pengaturanKeuangan.idCabang, enforcedCabang))
        : eq(pengaturanKeuangan.id, id)
    );
  revalidatePath("/pengaturan");
  return { success: true };
}

export interface PaymentChannelSettings {
  qrisStaticPayload: string;
  namaBank: string;
  nomorRekening: string;
  atasNamaRekening: string;
  isLocked: boolean;
}

export async function getPaymentChannelSettings(): Promise<PaymentChannelSettings> {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const idCabang = isHeadAdmin(session) ? null : session.user.idCabang;
  if (!idCabang) {
    return {
      qrisStaticPayload: "",
      namaBank: "",
      nomorRekening: "",
      atasNamaRekening: "",
      isLocked: false,
    };
  }

  const tenant = await getTenantById(idCabang);
  if (!tenant) {
    return {
      qrisStaticPayload: "",
      namaBank: "",
      nomorRekening: "",
      atasNamaRekening: "",
      isLocked: true,
    };
  }

  // Syarat: minimal salah satu fitur pembayaran portal (Top-Up atau Wakaf) aktif
  const isLocked =
    isFeatureLocked(tenant.fiturTerkunci, "keuangan.topup") &&
    isFeatureLocked(tenant.fiturTerkunci, "keuangan.wakaf");

  return {
    qrisStaticPayload: tenant.qrisStaticPayload || "",
    namaBank: tenant.namaBank || "",
    nomorRekening: tenant.nomorRekening || "",
    atasNamaRekening: tenant.atasNamaRekening || "",
    isLocked,
  };
}

export async function savePaymentChannelSettings(input: {
  qrisStaticPayload: string;
  namaBank: string;
  nomorRekening: string;
  atasNamaRekening: string;
}): Promise<{ success: boolean; message?: string; merchantName?: string }> {
  try {
    const session = await requireAdminAction({ feature: "system.pengaturan" });
    const idCabang = enforceCabangFilter(session);
    if (!idCabang) {
      return { success: false, message: "Lembaga tidak ditemukan." };
    }

    const tenant = await getTenantById(idCabang);
    if (!tenant) {
      return { success: false, message: "Data lembaga tidak ditemukan." };
    }

    const bothLocked =
      isFeatureLocked(tenant.fiturTerkunci, "keuangan.topup") &&
      isFeatureLocked(tenant.fiturTerkunci, "keuangan.wakaf");
    if (bothLocked) {
      return {
        success: false,
        message: "Pengaturan QRIS Master & Rekening terkunci karena modul pembayaran keuangan tidak aktif pada paket Anda.",
      };
    }

    const cleanQris = input.qrisStaticPayload.trim();
    let merchantName: string | undefined;
    if (cleanQris) {
      const check = validateAndExtractQrisInfo(cleanQris);
      if (!check.valid) {
        return { success: false, message: check.error || "Payload QRIS tidak valid." };
      }
      merchantName = check.merchantName;
    }

    await db
      .update(cabang)
      .set({
        qrisStaticPayload: cleanQris || null,
        namaBank: input.namaBank.trim() || null,
        nomorRekening: input.nomorRekening.trim() || null,
        atasNamaRekening: input.atasNamaRekening.trim() || null,
      })
      .where(eq(cabang.id, idCabang));

    revalidatePath("/pengaturan");
    revalidatePath("/portal-ortu/keuangan");
    revalidatePath("/portal-ortu/donasi");
    return {
      success: true,
      message: "Pengaturan QRIS Master & Rekening Bank berhasil disimpan.",
      merchantName,
    };
  } catch (error: unknown) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "Gagal menyimpan pengaturan pembayaran.",
    };
  }
}
