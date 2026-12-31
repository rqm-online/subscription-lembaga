"use server";

import { v2 as cloudinary, UploadApiResponse } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});


import { db } from "@/db";
import { pengaturanProfil, sesiAbsensi, pengaturanHariAktif, hariLibur, pengaturanAbsensiGlobal, pengumumanPortal, notifikasiPortal, santri, halaqoh, pengumumanGuru, notifikasiGuru, guru, idCardTemplates } from "@/db/schema";
import { eq, desc, and, asc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { requireAdminAction, requireKioskOrAdminAction, enforceCabangFilter, getAdminSession } from "@/lib/auth-guard";
import { getRequestTenantSlug } from "@/lib/tenant-context";
import { getTenantBySlug } from "@/lib/tenant";
import { parseThemeConfig, serializeThemeConfig } from "@/lib/theme";
import { archiveAutoAlpaInRange } from "@/lib/libur";
import { getWibDateParts } from "@/lib/date";

export async function getPengaturanProfil() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  const [profil] = await db
    .select()
    .from(pengaturanProfil)
    .where(enforcedCabang ? eq(pengaturanProfil.idCabang, enforcedCabang) : undefined)
    .limit(1);
  if (!profil) {
    return { id: "", namaRumahQuran: "Rumah Qur'an", urlLogo: "", warnaTema: "", passwordAbsensi: "", isPsbAktif: true, isCountdownAktif: false, batasWaktuPsb: null };
  }
  return profil;
}

export async function updatePengaturanProfil(data: { id?: string, namaRumahQuran: string, urlLogo?: string, warnaTema?: string, passwordAbsensi?: string, isPsbAktif?: boolean, isCountdownAktif?: boolean, batasWaktuPsb?: Date | null }) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  let id = data.id;
  if (!id) {
    const [existing] = await db
      .select()
      .from(pengaturanProfil)
      .where(enforcedCabang ? eq(pengaturanProfil.idCabang, enforcedCabang) : undefined)
      .limit(1);
    if (existing) {
      id = existing.id;
    } else {
      id = uuidv4();
      await db.insert(pengaturanProfil).values({
        id,
        idCabang: enforcedCabang || null,
        namaRumahQuran: data.namaRumahQuran,
        urlLogo: data.urlLogo,
        warnaTema: data.warnaTema,
        passwordAbsensi: data.passwordAbsensi,
        isPsbAktif: data.isPsbAktif !== undefined ? data.isPsbAktif : true,
        isCountdownAktif: data.isCountdownAktif !== undefined ? data.isCountdownAktif : false,
        batasWaktuPsb: data.batasWaktuPsb
      });
      revalidatePath("/");
      return { success: true };
    }
  }

  await db.update(pengaturanProfil).set({
    namaRumahQuran: data.namaRumahQuran,
    urlLogo: data.urlLogo,
    warnaTema: data.warnaTema,
    passwordAbsensi: data.passwordAbsensi,
    isPsbAktif: data.isPsbAktif,
    isCountdownAktif: data.isCountdownAktif,
    batasWaktuPsb: data.batasWaktuPsb
  }).where(
    enforcedCabang
      ? and(eq(pengaturanProfil.id, id), eq(pengaturanProfil.idCabang, enforcedCabang))
      : eq(pengaturanProfil.id, id)
  );

  revalidatePath("/", "layout");
  return { success: true };
}

export async function updateTemaAplikasi(warnaTema: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  const serialized = serializeThemeConfig(parseThemeConfig(warnaTema));
  const [existing] = await db
    .select()
    .from(pengaturanProfil)
    .where(enforcedCabang ? eq(pengaturanProfil.idCabang, enforcedCabang) : undefined)
    .limit(1);

  if (existing) {
    await db
      .update(pengaturanProfil)
      .set({ warnaTema: serialized })
      .where(eq(pengaturanProfil.id, existing.id));
  } else {
    await db.insert(pengaturanProfil).values({
      id: uuidv4(),
      idCabang: enforcedCabang || null,
      namaRumahQuran: "Rumah Qur'an",
      warnaTema: serialized,
    });
  }

  revalidatePath("/", "layout");
  return { success: true, warnaTema: serialized };
}

// --- Sesi Absensi CRUD ---

export async function getSesiAbsensiList() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  return await db
    .select()
    .from(sesiAbsensi)
    .where(enforcedCabang ? eq(sesiAbsensi.idCabang, enforcedCabang) : undefined);
}

export async function createSesiAbsensi(data: {
  namaSesi: string;
  waktuMulaiMasuk: string;
  waktuBatasMasuk: string;
  waktuMulaiPulang: string;
  waktuNormalPulang: string;
  waktuTutup: string;
}) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  const id = uuidv4();
  await db.insert(sesiAbsensi).values({
    id,
    idCabang: enforcedCabang || null,
    ...data
  });
  revalidatePath("/pengaturan");
  return id;
}

export async function updateSesiAbsensi(id: string, data: {
  namaSesi: string;
  waktuMulaiMasuk: string;
  waktuBatasMasuk: string;
  waktuMulaiPulang: string;
  waktuNormalPulang: string;
  waktuTutup: string;
}) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .update(sesiAbsensi)
    .set(data)
    .where(
      enforcedCabang
        ? and(eq(sesiAbsensi.id, id), eq(sesiAbsensi.idCabang, enforcedCabang))
        : eq(sesiAbsensi.id, id)
    );
  revalidatePath("/pengaturan");
  return true;
}

export async function deleteSesiAbsensi(id: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .delete(sesiAbsensi)
    .where(
      enforcedCabang
        ? and(eq(sesiAbsensi.id, id), eq(sesiAbsensi.idCabang, enforcedCabang))
        : eq(sesiAbsensi.id, id)
    );
  revalidatePath("/pengaturan");
  return true;
}

// --- Hari Aktif CRUD ---

export async function getHariAktifList() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  const data = await db
    .select()
    .from(pengaturanHariAktif)
    .where(enforcedCabang ? eq(pengaturanHariAktif.idCabang, enforcedCabang) : undefined);
  
  // Jika masih kosong, inisialisasi default
  if (data.length === 0) {
    const hariDefault = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
    for (const h of hariDefault) {
      const rowId = enforcedCabang ? `${enforcedCabang}_${h.toLowerCase()}` : h.toLowerCase();
      await db.insert(pengaturanHariAktif).values({
        id: rowId,
        idCabang: enforcedCabang || null,
        hari: h,
        isAktif: h !== "Minggu" // Misal minggu libur default
      }).onConflictDoNothing();
    }
    return await db
      .select()
      .from(pengaturanHariAktif)
      .where(enforcedCabang ? eq(pengaturanHariAktif.idCabang, enforcedCabang) : undefined);
  }
  return data;
}

export async function toggleHariAktif(id: string, isAktif: boolean) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .update(pengaturanHariAktif)
    .set({ isAktif })
    .where(
      enforcedCabang
        ? and(eq(pengaturanHariAktif.id, id), eq(pengaturanHariAktif.idCabang, enforcedCabang))
        : eq(pengaturanHariAktif.id, id)
    );
  revalidatePath("/pengaturan");
  return true;
}

// --- Hari Libur CRUD (Global & Parsial Per Halaqah) ---

export async function getHalaqohOptionsForLibur() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  return await db
    .select({ id: halaqoh.id, namaHalaqoh: halaqoh.namaHalaqoh })
    .from(halaqoh)
    .where(enforcedCabang ? eq(halaqoh.idCabang, enforcedCabang) : undefined)
    .orderBy(asc(halaqoh.namaHalaqoh));
}

export async function getHariLiburList() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  return await db
    .select({
      id: hariLibur.id,
      tanggal: hariLibur.tanggal,
      tanggalSelesai: hariLibur.tanggalSelesai,
      idHalaqoh: hariLibur.idHalaqoh,
      namaHalaqoh: halaqoh.namaHalaqoh,
      keterangan: hariLibur.keterangan,
      isAktif: hariLibur.isAktif,
    })
    .from(hariLibur)
    .leftJoin(halaqoh, eq(hariLibur.idHalaqoh, halaqoh.id))
    .where(enforcedCabang ? eq(hariLibur.idCabang, enforcedCabang) : undefined)
    .orderBy(desc(hariLibur.tanggal));
}

export async function addHariLibur(data: {
  tanggal: string;
  tanggalSelesai?: string | null;
  idHalaqoh?: string | null;
  keterangan: string;
  arsipkanAlpa?: boolean;
}) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  const tanggalMulai = data.tanggal;
  const tanggalAkhir = data.tanggalSelesai && data.tanggalSelesai >= tanggalMulai ? data.tanggalSelesai : null;
  const targetHalaqoh = data.idHalaqoh && data.idHalaqoh.trim() !== "" ? data.idHalaqoh : null;

  if (targetHalaqoh && enforcedCabang) {
    const [h] = await db
      .select({ id: halaqoh.id })
      .from(halaqoh)
      .where(and(eq(halaqoh.id, targetHalaqoh), eq(halaqoh.idCabang, enforcedCabang)))
      .limit(1);
    if (!h) {
      return { success: false, archivedCount: 0, message: "Halaqoh tidak ditemukan" };
    }
  }

  await db.insert(hariLibur).values({
    id: uuidv4(),
    idCabang: enforcedCabang || null,
    tanggal: tanggalMulai,
    tanggalSelesai: tanggalAkhir,
    idHalaqoh: targetHalaqoh,
    keterangan: data.keterangan.trim(),
    isAktif: true,
  });

  let archivedCount = 0;
  if (data.arsipkanAlpa) {
    archivedCount = await archiveAutoAlpaInRange(
      tanggalMulai,
      tanggalAkhir || tanggalMulai,
      targetHalaqoh,
      enforcedCabang
    );
  }

  revalidatePath("/pengaturan");
  revalidatePath("/laporan-absensi/rekap-bulanan");
  revalidatePath("/laporan-absensi/belum-hadir");
  revalidatePath("/dashboard");
  return { success: true, archivedCount };
}

export async function deleteHariLibur(id: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .delete(hariLibur)
    .where(
      enforcedCabang
        ? and(eq(hariLibur.id, id), eq(hariLibur.idCabang, enforcedCabang))
        : eq(hariLibur.id, id)
    );
  revalidatePath("/pengaturan");
  revalidatePath("/laporan-absensi/rekap-bulanan");
  revalidatePath("/laporan-absensi/belum-hadir");
  revalidatePath("/dashboard");
  return true;
}

export async function toggleHariLibur(id: string, isAktif: boolean) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .update(hariLibur)
    .set({ isAktif })
    .where(
      enforcedCabang
        ? and(eq(hariLibur.id, id), eq(hariLibur.idCabang, enforcedCabang))
        : eq(hariLibur.id, id)
    );
  revalidatePath("/pengaturan");
  revalidatePath("/laporan-absensi/rekap-bulanan");
  revalidatePath("/laporan-absensi/belum-hadir");
  revalidatePath("/dashboard");
  return true;
}

// --- Mode Sleep / Libur Semester (Global dengan tanggal & jam WIB) ---

export interface SleepSettingsDTO {
  id: string;
  isSleepAktif: boolean;
  sleepMulaiIso: string | null;
  sleepSelesaiIso: string | null;
  sleepKeterangan: string;
  sleepTermasukGuru: boolean;
}

export async function getPengaturanSleep(): Promise<SleepSettingsDTO> {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  const [data] = await db
    .select()
    .from(pengaturanAbsensiGlobal)
    .where(enforcedCabang ? eq(pengaturanAbsensiGlobal.idCabang, enforcedCabang) : undefined)
    .limit(1);
  if (!data) {
    const newId = uuidv4();
    await db.insert(pengaturanAbsensiGlobal).values({
      id: newId,
      idCabang: enforcedCabang || null,
      isAutoAlpaAktif: false,
      isSleepAktif: false,
      sleepTermasukGuru: true,
    });
    return {
      id: newId,
      isSleepAktif: false,
      sleepMulaiIso: null,
      sleepSelesaiIso: null,
      sleepKeterangan: "",
      sleepTermasukGuru: true,
    };
  }
  return {
    id: data.id,
    isSleepAktif: Boolean(data.isSleepAktif),
    sleepMulaiIso: data.sleepMulai ? new Date(data.sleepMulai).toISOString() : null,
    sleepSelesaiIso: data.sleepSelesai ? new Date(data.sleepSelesai).toISOString() : null,
    sleepKeterangan: data.sleepKeterangan || "",
    sleepTermasukGuru: data.sleepTermasukGuru !== undefined ? Boolean(data.sleepTermasukGuru) : true,
  };
}

export async function updatePengaturanSleep(data: {
  id?: string;
  isSleepAktif: boolean;
  sleepMulaiWibIso?: string | null; // Format YYYY-MM-DDTHH:mm:00+07:00
  sleepSelesaiWibIso?: string | null; // Format YYYY-MM-DDTHH:mm:59+07:00
  sleepKeterangan?: string;
  sleepTermasukGuru: boolean;
  arsipkanAlpa?: boolean;
}): Promise<{ success: boolean; message?: string; archivedCount?: number }> {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);

  let mulaiDate: Date | null = null;
  let selesaiDate: Date | null = null;

  if (data.sleepMulaiWibIso) {
    const parsed = new Date(data.sleepMulaiWibIso);
    if (Number.isNaN(parsed.getTime())) {
      return { success: false, message: "Format tanggal/jam mulai tidak valid." };
    }
    mulaiDate = parsed;
  }

  if (data.sleepSelesaiWibIso) {
    const parsed = new Date(data.sleepSelesaiWibIso);
    if (Number.isNaN(parsed.getTime())) {
      return { success: false, message: "Format tanggal/jam selesai tidak valid." };
    }
    selesaiDate = parsed;
  }

  if (data.isSleepAktif) {
    if (!mulaiDate || !selesaiDate) {
      return { success: false, message: "Tanggal & jam mulai serta selesai wajib diisi saat Mode Sleep aktif." };
    }
    if (mulaiDate.getTime() > selesaiDate.getTime()) {
      return { success: false, message: "Waktu mulai tidak boleh melebihi waktu selesai." };
    }
  }

  let targetId = data.id;
  if (!targetId) {
    const [existing] = await db
      .select({ id: pengaturanAbsensiGlobal.id })
      .from(pengaturanAbsensiGlobal)
      .where(enforcedCabang ? eq(pengaturanAbsensiGlobal.idCabang, enforcedCabang) : undefined)
      .limit(1);
    targetId = existing?.id;
  }

  const payload = {
    isSleepAktif: data.isSleepAktif,
    sleepMulai: mulaiDate,
    sleepSelesai: selesaiDate,
    sleepKeterangan: data.sleepKeterangan?.trim() || "Libur Semester",
    sleepTermasukGuru: data.sleepTermasukGuru,
  };

  if (!targetId) {
    targetId = uuidv4();
    await db.insert(pengaturanAbsensiGlobal).values({
      id: targetId,
      idCabang: enforcedCabang || null,
      isAutoAlpaAktif: false,
      ...payload,
    });
  } else {
    await db
      .update(pengaturanAbsensiGlobal)
      .set(payload)
      .where(
        enforcedCabang
          ? and(eq(pengaturanAbsensiGlobal.id, targetId), eq(pengaturanAbsensiGlobal.idCabang, enforcedCabang))
          : eq(pengaturanAbsensiGlobal.id, targetId)
      );
  }

  let archivedCount = 0;
  if (data.isSleepAktif && data.arsipkanAlpa && mulaiDate && selesaiDate) {
    const startStr = getWibDateParts(mulaiDate).isoDateString;
    const endStr = getWibDateParts(selesaiDate).isoDateString;
    archivedCount = await archiveAutoAlpaInRange(startStr, endStr, null, enforcedCabang);
  }

  revalidatePath("/pengaturan");
  revalidatePath("/pindai-qr");
  revalidatePath("/pindai-wajah");
  revalidatePath("/absensi/manual");
  revalidatePath("/laporan-absensi/rekap-bulanan");
  revalidatePath("/laporan-absensi/belum-hadir");
  revalidatePath("/dashboard");

  return { success: true, archivedCount };
}

// --- Pengaturan Absensi Global ---

export async function getPengaturanAbsensiGlobal() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  const [data] = await db
    .select()
    .from(pengaturanAbsensiGlobal)
    .where(enforcedCabang ? eq(pengaturanAbsensiGlobal.idCabang, enforcedCabang) : undefined)
    .limit(1);
  if (!data) {
    const newId = uuidv4();
    await db.insert(pengaturanAbsensiGlobal).values({
      id: newId,
      idCabang: enforcedCabang || null,
      isAutoAlpaAktif: false
    });
    return { id: newId, isAutoAlpaAktif: false };
  }
  return data;
}

export async function toggleAutoAlpa(id: string, isAutoAlpaAktif: boolean) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .update(pengaturanAbsensiGlobal)
    .set({ isAutoAlpaAktif })
    .where(
      enforcedCabang
        ? and(eq(pengaturanAbsensiGlobal.id, id), eq(pengaturanAbsensiGlobal.idCabang, enforcedCabang))
        : eq(pengaturanAbsensiGlobal.id, id)
    );
  revalidatePath("/pengaturan");
  return true;
}

// --- Pengaturan Thank You Page (Izin/Sakit) ---
import { pengaturanHalamanSukses } from "@/db/schema";

export async function getPengaturanHalamanSukses(explicitIdCabang?: string | null) {
  let targetCabang = explicitIdCabang ?? null;
  if (!targetCabang) {
    const adminSession = await getAdminSession();
    if (adminSession) {
      targetCabang = enforceCabangFilter(adminSession);
    } else {
      const slug = await getRequestTenantSlug();
      if (slug) {
        const tenant = await getTenantBySlug(slug);
        targetCabang = tenant?.id ?? "__unassigned__";
      }
    }
  }
  if (!targetCabang || targetCabang === "__unassigned__") {
    return {
      id: "",
      urlLogo: null,
      pesanHtml: '<h2 style="text-align:center;">Terima Kasih!</h2><p style="text-align:center;">Pengajuan izin/sakit santri telah berhasil dikirimkan dan tercatat di sistem kami.</p>'
    };
  }
  const [data] = await db
    .select()
    .from(pengaturanHalamanSukses)
    .where(eq(pengaturanHalamanSukses.idCabang, targetCabang))
    .limit(1);
  if (!data) {
    return { 
      id: "", 
      urlLogo: null, 
      pesanHtml: '<h2 style="text-align:center;">Terima Kasih!</h2><p style="text-align:center;">Pengajuan izin/sakit santri telah berhasil dikirimkan dan tercatat di sistem kami.</p>' 
    };
  }
  return data;
}

export async function updatePengaturanHalamanSukses(id: string, data: { urlLogo?: string | null, pesanHtml: string }) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  if (!id) {
    const newId = uuidv4();
    await db.insert(pengaturanHalamanSukses).values({
      id: newId,
      idCabang: enforcedCabang || null,
      urlLogo: data.urlLogo,
      pesanHtml: data.pesanHtml,
      diperbaruiPada: new Date()
    });
  } else {
    await db.update(pengaturanHalamanSukses).set({
      urlLogo: data.urlLogo,
      pesanHtml: data.pesanHtml,
      diperbaruiPada: new Date()
    }).where(
      enforcedCabang
        ? and(eq(pengaturanHalamanSukses.id, id), eq(pengaturanHalamanSukses.idCabang, enforcedCabang))
        : eq(pengaturanHalamanSukses.id, id)
    );
  }
  revalidatePath("/pengaturan");
  return true;
}

export async function uploadLogoHalamanSukses(formData: FormData) {
  await requireAdminAction();
  const file = formData.get("logo") as File;
  if (!file || file.size === 0) {
    throw new Error("Tidak ada file yang diunggah.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const mimeType = file.type || "image/png";
  const base64Data = buffer.toString("base64");
  const dataUrl = `data:${mimeType};base64,${base64Data}`;

  return dataUrl;
}

export async function uploadImageToCloudinary(
  formData: FormData,
  folder: string = "pengaturan_logo"
) {
  await requireAdminAction();
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "Konfigurasi Cloudinary (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) belum diisi di .env / Environment Variables."
    );
  }

  const file = formData.get("file") as File | null;
  if (!file || file.size === 0) {
    throw new Error("Tidak ada file yang diunggah.");
  }

  if (file.size > 4 * 1024 * 1024) {
    throw new Error("Ukuran gambar terlalu besar (maksimal 4 MB). Silakan kompres gambar terlebih dahulu.");
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });

  const buffer = Buffer.from(await file.arrayBuffer());
  return new Promise<string>((resolve, reject) => {
    cloudinary.uploader.upload_stream(
      { folder, resource_type: "image" },
      (error, result) => {
        if (error || !result) {
          const msg =
            error && typeof error === "object" && "message" in error
              ? String((error as { message: unknown }).message)
              : "Gagal mengunggah gambar ke Cloudinary.";
          reject(new Error(msg));
        } else {
          resolve(result.secure_url);
        }
      }
    ).end(buffer);
  });
}

export async function uploadLogoProfil(
  formData: FormData,
  folder: string = "pengaturan_logo"
): Promise<{
  success: boolean;
  url?: string;
  message?: string;
}> {
  try {
    const url = await uploadImageToCloudinary(formData, folder);
    return { success: true, url };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal mengunggah gambar.";
    return { success: false, message };
  }
}
// --- Pengaturan Humas (WhatsApp Fonnte) ---
import { pengaturanHumas, templatePesan } from "@/db/schema";

export async function getPengaturanHumas() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  const [data] = await db
    .select()
    .from(pengaturanHumas)
    .where(enforcedCabang ? eq(pengaturanHumas.idCabang, enforcedCabang) : undefined)
    .limit(1);
  if (!data) {
    const newId = uuidv4();
    await db.insert(pengaturanHumas).values({
      id: newId,
      idCabang: enforcedCabang || null,
      tokenFonnte: "",
      nomorAdmin: "",
      isAktif: false
    });
    return { id: newId, tokenFonnte: "", nomorAdmin: "", isAktif: false, nomorReminder: "", isReminderAktif: false, waktuKirimWaAlpa: "08:00" };
  }
  return data;
}

export async function updatePengaturanHumas(data: { id: string, tokenFonnte: string, nomorAdmin?: string, isAktif: boolean, nomorReminder?: string, isReminderAktif?: boolean, waktuKirimWaAlpa?: string }) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  const { id, ...updateData } = data;
  await db
    .update(pengaturanHumas)
    .set(updateData)
    .where(
      enforcedCabang
        ? and(eq(pengaturanHumas.id, id), eq(pengaturanHumas.idCabang, enforcedCabang))
        : eq(pengaturanHumas.id, id)
    );
  revalidatePath("/pengaturan");
  return true;
}

// --- Fonnte Tokens CRUD & Realtime Quota ---
import { fonnteTokens } from "@/db/schema";

export async function getFonnteTokens() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  return await db
    .select()
    .from(fonnteTokens)
    .where(enforcedCabang ? eq(fonnteTokens.idCabang, enforcedCabang) : undefined)
    .orderBy(desc(fonnteTokens.isActive));
}

export async function saveFonnteToken(data: { id?: string, name: string, token: string, isActive: boolean }) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  if (data.id) {
    if (data.isActive) {
      await db
        .update(fonnteTokens)
        .set({ isActive: false, isExhausted: false })
        .where(enforcedCabang ? eq(fonnteTokens.idCabang, enforcedCabang) : undefined);
    }
    await db.update(fonnteTokens).set({
      name: data.name,
      token: data.token,
      isActive: data.isActive,
      updatedAt: new Date()
    }).where(
      enforcedCabang
        ? and(eq(fonnteTokens.id, data.id), eq(fonnteTokens.idCabang, enforcedCabang))
        : eq(fonnteTokens.id, data.id)
    );
  } else {
    if (data.isActive) {
      await db
        .update(fonnteTokens)
        .set({ isActive: false, isExhausted: false })
        .where(enforcedCabang ? eq(fonnteTokens.idCabang, enforcedCabang) : undefined);
    }
    await db.insert(fonnteTokens).values({
      id: uuidv4(),
      idCabang: enforcedCabang || null,
      name: data.name,
      token: data.token,
      isActive: data.isActive,
      isExhausted: false,
      updatedAt: new Date()
    });
  }
  revalidatePath("/pengaturan");
  return true;
}

export async function deleteFonnteToken(id: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .delete(fonnteTokens)
    .where(
      enforcedCabang
        ? and(eq(fonnteTokens.id, id), eq(fonnteTokens.idCabang, enforcedCabang))
        : eq(fonnteTokens.id, id)
    );
  revalidatePath("/pengaturan");
  return true;
}

export async function checkFonnteQuota(token: string) {
  await requireAdminAction();
  try {
    const res = await fetch("https://api.fonnte.com/device", {
      method: "POST",
      headers: { Authorization: token }
    });
    const data = await res.json();
    return data;
  } catch (err: any) {
    return { status: false, reason: err.message };
  }
}

// --- Template Pesan CRUD ---
export async function getTemplatePesanList() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  return await db
    .select()
    .from(templatePesan)
    .where(enforcedCabang ? eq(templatePesan.idCabang, enforcedCabang) : undefined);
}

export async function saveTemplatePesan(data: { id?: string, jenisPesan: string, isiPesan: string, isAktif: boolean }) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  if (data.id) {
    await db.update(templatePesan).set({
      jenisPesan: data.jenisPesan,
      isiPesan: data.isiPesan,
      isAktif: data.isAktif
    }).where(
      enforcedCabang
        ? and(eq(templatePesan.id, data.id), eq(templatePesan.idCabang, enforcedCabang))
        : eq(templatePesan.id, data.id)
    );
  } else {
    await db.insert(templatePesan).values({
      id: uuidv4(),
      idCabang: enforcedCabang || null,
      jenisPesan: data.jenisPesan,
      isiPesan: data.isiPesan,
      isAktif: data.isAktif
    });
  }
  revalidatePath("/pengaturan");
  return true;
}

export async function deleteTemplatePesan(id: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .delete(templatePesan)
    .where(
      enforcedCabang
        ? and(eq(templatePesan.id, id), eq(templatePesan.idCabang, enforcedCabang))
        : eq(templatePesan.id, id)
    );
  revalidatePath("/pengaturan");
  return true;
}

export async function toggleTemplatePesan(id: string, isAktif: boolean) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .update(templatePesan)
    .set({ isAktif })
    .where(
      enforcedCabang
        ? and(eq(templatePesan.id, id), eq(templatePesan.idCabang, enforcedCabang))
        : eq(templatePesan.id, id)
    );
  revalidatePath("/pengaturan");
  return true;
}
export async function seedDefaultTemplates() {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  const templatesToSeed = [
    // ABSEN MASUK
    {
      jenisPesan: "absen_masuk",
      isiPesan: "Assalamu'alaikum Ayah/Bunda. Alhamdulillah, ananda [NAMA_SANTRI] telah hadir di Rumah Qur'an pada pukul [WAKTU]. Semoga Allah jadikan setiap langkahnya menuju majelis ilmu sebagai pemberat timbangan amal kebaikan. Jazakumullah khairan.",
      isAktif: true
    },
    {
      jenisPesan: "absen_masuk",
      isiPesan: "Assalamu'alaikum wr. wb. Kami menginformasikan bahwa ananda [NAMA_SANTRI] sudah tiba di halaqah pada jam [WAKTU]. Semoga Allah SWT senantiasa memberikan kemudahan dan kefahaman dalam menuntut ilmu. Aamiin.",
      isAktif: true
    },
    {
      jenisPesan: "absen_masuk",
      isiPesan: "Assalamu'alaikum. Puji syukur, ananda [NAMA_SANTRI] telah masuk kelas ([WAKTU]). 'Barangsiapa menempuh jalan untuk menuntut ilmu, Allah akan mudahkan baginya jalan menuju surga' (HR. Muslim).",
      isAktif: true
    },

    // ABSEN PULANG
    {
      jenisPesan: "absen_pulang",
      isiPesan: "Assalamu'alaikum. Alhamdulillah kegiatan belajar hari ini telah usai. Ananda [NAMA_SANTRI] telah pulang pada pukul [WAKTU]. Semoga ilmu yang didapat hari ini berkah dan bermanfaat.",
      isAktif: true
    },
    {
      jenisPesan: "absen_pulang",
      isiPesan: "Assalamu'alaikum Ayah/Bunda. Ananda [NAMA_SANTRI] telah menyelesaikan halaqah dan absen pulang jam [WAKTU]. Semoga lelahnya menjadi Lillah dan kelak menjadi ahlul qur'an yang membanggakan keluarga. Aamiin.",
      isAktif: true
    },
    {
      jenisPesan: "absen_pulang",
      isiPesan: "Assalamu'alaikum wr. wb. Kami infokan bahwa ananda [NAMA_SANTRI] sudah bersiap pulang pukul [WAKTU]. Terima kasih atas dukungan Ayah/Bunda. Semoga Allah senantiasa merahmati keluarga di rumah.",
      isAktif: true
    },

    // ABSEN TELAT
    {
      jenisPesan: "absen_telat",
      isiPesan: "Assalamu'alaikum. Ananda [NAMA_SANTRI] hari ini hadir terlambat pada pukul [WAKTU]. Mohon kerjasamanya agar esok hari bisa hadir lebih tepat waktu, agar keberkahan awal majelis tidak terlewat. Jazakumullah khairan.",
      isAktif: true
    },
    {
      jenisPesan: "absen_telat",
      isiPesan: "Assalamu'alaikum Ayah/Bunda. Kami menginfokan ananda [NAMA_SANTRI] datang terlambat di kelas pada pukul [WAKTU]. Kedisiplinan adalah kunci kesuksesan seorang penuntut ilmu. Mohon dukungannya di rumah. Terima kasih.",
      isAktif: true
    },

    // ALPA ORTU
    {
      jenisPesan: "alpa_ortu",
      isiPesan: "Assalamu'alaikum Ayah/Bunda. Hari ini ananda [NAMA_SANTRI] belum tercatat kehadirannya (Alpa) di halaqah. Jika ananda berhalangan hadir, mohon berkenan memberikan konfirmasi izin. Semoga Allah senantiasa melindungi kita semua.",
      isAktif: true
    },
    {
      jenisPesan: "alpa_ortu",
      isiPesan: "Assalamu'alaikum. Kami merindukan kehadiran ananda [NAMA_SANTRI] di majelis hari ini. Sampai saat ini ananda berstatus Alpa. Apabila ada udzur syar'i, mohon diinformasikan kepada ustaz/ustazah. Jazakumullah khairan.",
      isAktif: true
    },

    // IZIN ORTU
    {
      jenisPesan: "izin_ortu",
      isiPesan: "Assalamu'alaikum. Pengajuan izin (Keterangan: [KETERANGAN]) untuk ananda [NAMA_SANTRI] pada tanggal [TANGGAL] telah kami catat. Semoga urusannya dimudahkan Allah dan yang sakit segera diangkat penyakitnya. Aamiin.",
      isAktif: true
    },
    {
      jenisPesan: "izin_ortu",
      isiPesan: "Assalamu'alaikum Ayah/Bunda. Kami telah merekap izin ananda [NAMA_SANTRI] (Alasan: [KETERANGAN]). Semoga Allah SWT senantiasa memberikan kelapangan. Kami tunggu kehadirannya kembali di halaqah dengan semangat baru.",
      isAktif: true
    },

    // RAPOR BULANAN
    {
      jenisPesan: "rapor_bulanan",
      isiPesan: "Assalamu'alaikum Warahmatullahi Wabarakatuh,\nBapak/Ibu Wali dari [NAMA_SANTRI],\n\nBerikut kami sampaikan Rapor Kedisiplinan Bulan Ini:\n✅ Hadir: [TOTAL_HADIR] kali\n🤒 Sakit: [TOTAL_SAKIT] hari\n✉️ Izin: [TOTAL_IZIN] hari\n❌ Alpa: [TOTAL_ALPA] kali\n\n🏅 Total Poin Santri: [TOTAL_POIN]\n\nSemoga Ananda semakin disiplin dan istiqomah dalam menuntut ilmu.\nJazakumullah Khairan.",
      isAktif: true
    },

    // KEUANGAN
    {
      jenisPesan: "topup_tabungan_approve",
      isiPesan: "Assalamu'alaikum Ayah/Bunda. Alhamdulillah, pengajuan Top-up Tabungan ananda [NAMA_SANTRI] sebesar [NOMINAL] telah berhasil kami verifikasi. Saldo tabungan saat ini: [SALDO_AKHIR]. Jazakumullah khairan.",
      isAktif: true
    },
    {
      jenisPesan: "infaq_kas_approve",
      isiPesan: "Assalamu'alaikum Ayah/Bunda. Alhamdulillah, pembayaran Infaq & Kas ananda [NAMA_SANTRI] sebesar [NOMINAL] telah berhasil kami verifikasi. Jazakumullah khairan atas partisipasinya.",
      isAktif: true
    },
    {
      jenisPesan: "infaq_saja_approve",
      isiPesan: "Assalamu'alaikum Ayah/Bunda. Alhamdulillah, pembayaran Infaq ananda [NAMA_SANTRI] sebesar [NOMINAL] telah berhasil kami verifikasi. Semoga pahalanya mengalir tiada henti. Jazakumullah khairan.",
      isAktif: true
    },
    {
      jenisPesan: "kas_saja_approve",
      isiPesan: "Assalamu'alaikum Ayah/Bunda. Alhamdulillah, pembayaran Uang Kas ananda [NAMA_SANTRI] sebesar [NOMINAL] telah berhasil kami verifikasi. Jazakumullah khairan.",
      isAktif: true
    },

    // PSB
    {
      jenisPesan: "psb_daftar_baru",
      isiPesan: "Assalamu'alaikum.\n\nTerima kasih sudah mendaftar di [NAMA_LEMBAGA].\nSemua data atas nama ananda *[NAMA_SANTRI]* sudah kami rekap dengan baik pada [TANGGAL] pukul [WAKTU] WIB.\n\nMohon ditunggu informasi update melalui WhatsApp dari Admin kami.\n\n_Mohon simpan (save) nomor ini untuk menghindari pesan terdeteksi sebagai Spam._",
      isAktif: true
    }
  ];

  let addedCount = 0;
  for (const tmpl of templatesToSeed) {
    await db.insert(templatePesan).values({
      id: uuidv4(),
      idCabang: enforcedCabang || null,
      jenisPesan: tmpl.jenisPesan,
      isiPesan: tmpl.isiPesan,
      isAktif: tmpl.isAktif
    });
    addedCount++;
  }

  revalidatePath("/pengaturan");
  return addedCount;
}


export async function getPengumumanPortal() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  return await db
    .select()
    .from(pengumumanPortal)
    .where(enforcedCabang ? eq(pengumumanPortal.idCabang, enforcedCabang) : undefined)
    .orderBy(desc(pengumumanPortal.tanggal));
}

export async function tambahPengumuman(judul: string, isi: string, isAktif: boolean) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);

  await db.insert(pengumumanPortal).values({
    id: uuidv4(),
    idCabang: enforcedCabang || null,
    judul,
    isi,
    tanggal: new Date(),
    isAktif,
    idAdmin: session.user.id
  });

  if (isAktif) {
    const santriList = await db
      .select({ id: santri.id, idCabang: santri.idCabang })
      .from(santri)
      .where(
        enforcedCabang
          ? and(eq(santri.statusSantri, "aktif"), eq(santri.idCabang, enforcedCabang))
          : eq(santri.statusSantri, "aktif")
      );
    for (const s of santriList) {
      await db.insert(notifikasiPortal).values({
        id: uuidv4(),
        idSantri: s.id,
        judul: judul,
        isi: isi,
        jenis: 'pengumuman',
        isRead: false,
        tanggal: new Date()
      });
    }
  }

  revalidatePath('/pengaturan');
  revalidatePath('/portal-ortu');
}

export async function updatePengumuman(id: string, judul: string, isi: string, isAktif: boolean) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);

  await db
    .update(pengumumanPortal)
    .set({ judul, isi, isAktif })
    .where(
      enforcedCabang
        ? and(eq(pengumumanPortal.id, id), eq(pengumumanPortal.idCabang, enforcedCabang))
        : eq(pengumumanPortal.id, id)
    );

  revalidatePath('/pengaturan');
  revalidatePath('/portal-ortu');
}

export async function hapusPengumuman(id: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);

  await db
    .delete(pengumumanPortal)
    .where(
      enforcedCabang
        ? and(eq(pengumumanPortal.id, id), eq(pengumumanPortal.idCabang, enforcedCabang))
        : eq(pengumumanPortal.id, id)
    );
  revalidatePath('/pengaturan');
  revalidatePath('/portal-ortu');
}


// --- PENGATURAN AUDIO NOTIFIKASI ---
export async function getAudioSettings() {
  const { adminSession, kioskIdCabang } = await requireKioskOrAdminAction();
  const slug = await getRequestTenantSlug();
  let effectiveCabang: string | null = null;
  if (slug) {
    const tenant = await getTenantBySlug(slug);
    effectiveCabang = tenant?.id ?? "__unassigned__";
  } else if (adminSession) {
    effectiveCabang = enforceCabangFilter(adminSession);
  } else if (kioskIdCabang) {
    effectiveCabang = kioskIdCabang;
  }
  const [data] = await db
    .select()
    .from(pengaturanAbsensiGlobal)
    .where(effectiveCabang ? eq(pengaturanAbsensiGlobal.idCabang, effectiveCabang) : undefined)
    .limit(1);
  return data || null;
}

export async function updateAudioSettings(formData: FormData) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  const isAudioMasukAktif = formData.get('isAudioMasukAktif') === 'true';
  const isAudioPulangAktif = formData.get('isAudioPulangAktif') === 'true';
  const isAudioGagalAktif = formData.get('isAudioGagalAktif') === 'true';
  
  const fileMasuk = formData.get('fileMasuk') as File | null;
  const filePulang = formData.get('filePulang') as File | null;
  const fileGagal = formData.get('fileGagal') as File | null;

  let urlAudioMasuk = formData.get('urlAudioMasuk') as string | null;
  let urlAudioPulang = formData.get('urlAudioPulang') as string | null;
  let urlAudioGagal = formData.get('urlAudioGagal') as string | null;

  async function uploadToCloudinary(file: File) {
    if (file.size === 0) return null;
    const buffer = Buffer.from(await file.arrayBuffer());
    return new Promise<string>((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        { folder: "audio_absensi", resource_type: "video" }, // audio is treated as video in cloudinary
        (error, result) => {
          if (error || !result) reject(error);
          else resolve(result.secure_url);
        }
      ).end(buffer);
    });
  }

  try {
    if (fileMasuk && fileMasuk.size > 0) {
      urlAudioMasuk = await uploadToCloudinary(fileMasuk);
    }
    if (filePulang && filePulang.size > 0) {
      urlAudioPulang = await uploadToCloudinary(filePulang);
    }
    if (fileGagal && fileGagal.size > 0) {
      urlAudioGagal = await uploadToCloudinary(fileGagal);
    }

    const [existing] = await db
      .select()
      .from(pengaturanAbsensiGlobal)
      .where(enforcedCabang ? eq(pengaturanAbsensiGlobal.idCabang, enforcedCabang) : undefined)
      .limit(1);
    
    if (existing) {
      await db.update(pengaturanAbsensiGlobal)
        .set({
          isAudioMasukAktif,
          isAudioPulangAktif,
          isAudioGagalAktif,
          urlAudioMasuk,
          urlAudioPulang,
          urlAudioGagal
        })
        .where(eq(pengaturanAbsensiGlobal.id, existing.id));
    } else {
      await db.insert(pengaturanAbsensiGlobal).values({
        id: uuidv4(),
        idCabang: enforcedCabang || null,
        isAudioMasukAktif,
        isAudioPulangAktif,
        isAudioGagalAktif,
        urlAudioMasuk,
        urlAudioPulang,
        urlAudioGagal
      });
    }

    revalidatePath("/pengaturan");
    return { success: true, message: "Pengaturan audio berhasil disimpan" };
  } catch (error) {
    console.error(error);
    return { success: false, message: "Gagal menyimpan pengaturan audio" };
  }
}

export async function getPengumumanGuru() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  return await db
    .select()
    .from(pengumumanGuru)
    .where(enforcedCabang ? eq(pengumumanGuru.idCabang, enforcedCabang) : undefined)
    .orderBy(desc(pengumumanGuru.tanggal));
}

export async function tambahPengumumanGuru(judul: string, isi: string, isAktif: boolean) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);

  await db.insert(pengumumanGuru).values({
    id: uuidv4(),
    idCabang: enforcedCabang || null,
    judul,
    isi,
    tanggal: new Date(),
    isAktif,
    idAdmin: session.user.id
  });

  if (isAktif) {
    const guruList = await db
      .select({ id: guru.id, idCabang: guru.idCabang })
      .from(guru)
      .where(enforcedCabang ? eq(guru.idCabang, enforcedCabang) : undefined);
    for (const g of guruList) {
      await db.insert(notifikasiGuru).values({
        id: uuidv4(),
        idGuru: g.id,
        judul: judul,
        isi: isi,
        jenis: 'pengumuman',
        isRead: false,
        tanggal: new Date()
      });
    }
  }

  revalidatePath('/pengaturan');
  revalidatePath('/portal-guru');
}

export async function updatePengumumanGuru(id: string, judul: string, isi: string, isAktif: boolean) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);

  await db
    .update(pengumumanGuru)
    .set({ judul, isi, isAktif })
    .where(
      enforcedCabang
        ? and(eq(pengumumanGuru.id, id), eq(pengumumanGuru.idCabang, enforcedCabang))
        : eq(pengumumanGuru.id, id)
    );
  
  revalidatePath('/pengaturan');
  revalidatePath('/portal-guru');
}

export async function hapusPengumumanGuru(id: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);

  await db
    .delete(pengumumanGuru)
    .where(
      enforcedCabang
        ? and(eq(pengumumanGuru.id, id), eq(pengumumanGuru.idCabang, enforcedCabang))
        : eq(pengumumanGuru.id, id)
    );
  revalidatePath('/pengaturan');
  revalidatePath('/portal-guru');
}

export async function getActiveIdCardTemplate(tipe: string) {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  try {
    const template = await db.query.idCardTemplates.findFirst({
      where: enforcedCabang
        ? and(
            eq(idCardTemplates.tipe, tipe),
            eq(idCardTemplates.isActive, true),
            eq(idCardTemplates.idCabang, enforcedCabang)
          )
        : and(eq(idCardTemplates.tipe, tipe), eq(idCardTemplates.isActive, true))
    });
    return template || null;
  } catch (e) {
    return null;
  }
}

export async function getIdCardTemplates() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  return await db
    .select()
    .from(idCardTemplates)
    .where(enforcedCabang ? eq(idCardTemplates.idCabang, enforcedCabang) : undefined)
    .orderBy(desc(idCardTemplates.createdAt));
}

export async function saveIdCardTemplate(data: { id?: string, tipe: string, nama: string, backgroundUrl: string, isActive: boolean }) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  if (data.isActive) {
    await db
      .update(idCardTemplates)
      .set({ isActive: false })
      .where(
        enforcedCabang
          ? and(eq(idCardTemplates.tipe, data.tipe), eq(idCardTemplates.idCabang, enforcedCabang))
          : eq(idCardTemplates.tipe, data.tipe)
      );
  }
  
  if (data.id) {
    await db.update(idCardTemplates).set({
      nama: data.nama,
      backgroundUrl: data.backgroundUrl,
      isActive: data.isActive
    }).where(
      enforcedCabang
        ? and(eq(idCardTemplates.id, data.id), eq(idCardTemplates.idCabang, enforcedCabang))
        : eq(idCardTemplates.id, data.id)
    );
  } else {
    await db.insert(idCardTemplates).values({
      id: uuidv4(),
      idCabang: enforcedCabang || null,
      tipe: data.tipe,
      nama: data.nama,
      backgroundUrl: data.backgroundUrl,
      isActive: data.isActive,
      createdAt: new Date()
    });
  }
}

export async function deleteIdCardTemplate(id: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .delete(idCardTemplates)
    .where(
      enforcedCabang
        ? and(eq(idCardTemplates.id, id), eq(idCardTemplates.idCabang, enforcedCabang))
        : eq(idCardTemplates.id, id)
    );
}

export async function setActiveIdCardTemplate(id: string, tipe: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .update(idCardTemplates)
    .set({ isActive: false })
    .where(
      enforcedCabang
        ? and(eq(idCardTemplates.tipe, tipe), eq(idCardTemplates.idCabang, enforcedCabang))
        : eq(idCardTemplates.tipe, tipe)
    );
  await db
    .update(idCardTemplates)
    .set({ isActive: true })
    .where(
      enforcedCabang
        ? and(eq(idCardTemplates.id, id), eq(idCardTemplates.idCabang, enforcedCabang))
        : eq(idCardTemplates.id, id)
    );
}

export async function updateIdCardLayout(id: string, layout: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .update(idCardTemplates)
    .set({ layout })
    .where(
      enforcedCabang
        ? and(eq(idCardTemplates.id, id), eq(idCardTemplates.idCabang, enforcedCabang))
        : eq(idCardTemplates.id, id)
    );
}


