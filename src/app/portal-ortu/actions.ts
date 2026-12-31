"use server";

import { db } from "@/db";
import { santri, perizinanSantri, absensi, pengaturanHumas, mutabaahSetoran } from "@/db/schema";
import { eq, desc, and, gte, lte } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { v2 as cloudinary, UploadApiResponse } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});
import { sendTemplatedMessage } from "@/lib/fonnte";
import { formatDateID, formatTimeID, getWibDateParts, getWibDayOfWeek } from "@/lib/date";
import { loadHolidayContext, getHolidayReasonAtInstant } from "@/lib/libur";
import { halaqoh } from "@/db/schema";
import { logAdminNotification } from "@/lib/admin-notifications";

import { signToken, verifyToken } from "@/lib/jwt";
import {
  checkRateLimit,
  getRequestIp,
  recordFailure,
  resetRateLimit,
} from "@/lib/rate-limit";
import { getTenantById, getTenantBySlug } from "@/lib/tenant";
import { checkPublicTenantAvailability, getRequestTenantSlug } from "@/lib/tenant-context";

const ORTU_MAX_IP_FAILURES = 20;
const ORTU_MAX_NIS_FAILURES = 5;
const ORTU_WINDOW_MS = 15 * 60 * 1000;

export async function loginOrtu(nis: string, tenantSlug?: string | null) {
  const normalizedNis = nis?.trim() || "";
  if (!normalizedNis) {
    return { success: false, message: "NIS wajib diisi" };
  }

  const slug = (tenantSlug || (await getRequestTenantSlug()))?.trim().toLowerCase();
  if (!slug) {
    return { success: false, message: "Lembaga tidak ditemukan. Gunakan link portal resmi lembaga Anda." };
  }

  const tenant = await getTenantBySlug(slug);
  if (!tenant) {
    return { success: false, message: "Lembaga tidak ditemukan." };
  }

  const availability = checkPublicTenantAvailability(tenant, "portal.ortu");
  if (!availability.allowed) {
    return { success: false, message: availability.message };
  }

  const ip = await getRequestIp();
  const ipKey = `ortu_login_ip:${tenant.id}:${ip}`;
  const nisKey = `ortu_login_nis:${tenant.id}:${ip}:${normalizedNis}`;

  const ipLimit = checkRateLimit(ipKey, ORTU_MAX_IP_FAILURES, ORTU_WINDOW_MS);
  const nisLimit = checkRateLimit(nisKey, ORTU_MAX_NIS_FAILURES, ORTU_WINDOW_MS);
  if (!ipLimit.allowed || !nisLimit.allowed) {
    const retrySec = Math.max(ipLimit.retryAfterSeconds, nisLimit.retryAfterSeconds);
    return {
      success: false,
      message: `Terlalu banyak percobaan masuk. Silakan coba lagi dalam ${Math.ceil(retrySec / 60)} menit.`,
    };
  }

  const [data] = await db
    .select()
    .from(santri)
    .where(and(eq(santri.nomorInduk, normalizedNis), eq(santri.idCabang, tenant.id)))
    .limit(1);

  if (!data) {
    recordFailure(ipKey, ORTU_WINDOW_MS);
    recordFailure(nisKey, ORTU_WINDOW_MS);
    return { success: false, message: "NIS tidak ditemukan di lembaga ini" };
  }

  if (data.statusSantri !== "aktif") {
    recordFailure(ipKey, ORTU_WINDOW_MS);
    recordFailure(nisKey, ORTU_WINDOW_MS);
    return { success: false, message: "NIS Belum aktif atau Belum Terdaftar. Hubungi admin." };
  }

  resetRateLimit(ipKey);
  resetRateLimit(nisKey);

  // Set session cookie dengan idCabang
  const cookieStore = await cookies();
  const token = await signToken({ id: data.id, role: 'ortu', idCabang: tenant.id });
  cookieStore.set("ortu_session", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30, // 30 days
    path: "/"
  });

  return { success: true, santri: data };
}

export async function getOrtuSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get("ortu_session")?.value;
  if (!token) return null;

  const payload = await verifyToken(token);
  if (!payload || !payload.id || payload.role !== 'ortu') return null;
  const idSantri = payload.id as string;

  const [data] = await db.select().from(santri).where(eq(santri.id, idSantri)).limit(1);
  if (!data || data.statusSantri !== "aktif") return null;

  const requestSlug = await getRequestTenantSlug();
  if (requestSlug) {
    const tenant = await getTenantBySlug(requestSlug);
    if (!tenant || data.idCabang !== tenant.id) return null;
    if (payload.idCabang && payload.idCabang !== tenant.id) return null;
    if (!checkPublicTenantAvailability(tenant, "portal.ortu").allowed) return null;
  } else if (data.idCabang) {
    const tenant = await getTenantById(data.idCabang);
    if (!tenant || !checkPublicTenantAvailability(tenant, "portal.ortu").allowed) return null;
  }

  return data;
}

export async function logoutOrtu() {
  const cookieStore = await cookies();
  cookieStore.delete("ortu_session");
  return { success: true };
}

export async function cekStatusLiburIzin() {
  const session = await getOrtuSession();
  const rawNow = new Date();
  const holidayCtx = await loadHolidayContext(session?.idCabang);
  const reason = getHolidayReasonAtInstant(holidayCtx, rawNow, {
    idHalaqoh: session?.idHalaqoh ?? null,
    isGuru: false,
  });

  if (reason) {
    return { isLibur: true, message: `Afwan, Hari ini Libur KBM (${reason}), dan tidak perlu izin.` };
  }

  return { isLibur: false };
}

export async function submitIzin(formData: FormData) {
  const session = await getOrtuSession();
  if (!session) {
    return { success: false, message: "Akses ditolak. Silakan login kembali." };
  }
  const { getTenantLockedFeaturesById } = await import("@/lib/tenant");
  const { isFeatureLocked } = await import("@/lib/features");
  const lockedFeatures = await getTenantLockedFeaturesById(session.idCabang);
  if (isFeatureLocked(lockedFeatures, "laporan.perizinan")) {
    return { success: false, message: "Fitur perizinan dikunci pada paket lembaga Anda." };
  }
  const idSantri = session.id;

  const kategori = formData.get("kategori") as string;
  const keterangan = formData.get("keterangan") as string;
  const jumlahHariStr = formData.get("jumlahHari") as string;
  const buktiFile = formData.get("buktiFile") as File | null;

  if (!kategori || !keterangan || !jumlahHariStr) {
    return { success: false, message: "Data tidak lengkap" };
  }

  const jumlahHari = parseInt(jumlahHariStr, 10);
  if (isNaN(jumlahHari) || jumlahHari < 1 || jumlahHari > 9) {
    return { success: false, message: "Jumlah hari tidak valid" };
  }

  // --- PAKSA ZONA WAKTU LOKAL WIB (Asia/Jakarta) ---
  const options = { timeZone: "Asia/Jakarta" };
  const rawNow = new Date();
  
  // 2. Dapatkan string tanggal format YYYY-MM-DD
  const dateFormatter = new Intl.DateTimeFormat('en-CA', { ...options, year: 'numeric', month: '2-digit', day: '2-digit' });
  const todayStr = dateFormatter.format(rawNow);

  // --- VALIDASI HARI LIBUR, LIBUR PARSIAL & MODE SLEEP ---
  const holidayCtx = await loadHolidayContext(session.idCabang);
  const liburReason = getHolidayReasonAtInstant(holidayCtx, rawNow, {
    idHalaqoh: session.idHalaqoh,
    isGuru: false,
  });
  if (liburReason) {
    return { success: false, message: `Hari ini sedang libur (${liburReason}). Tidak perlu mengajukan izin.` };
  }

  const startDate = new Date(`${todayStr}T00:00:00.000+07:00`);
  const targetDate = new Date(startDate);
  targetDate.setDate(targetDate.getDate() + (jumlahHari - 1));
  const targetStr = dateFormatter.format(targetDate);
  const endDate = new Date(`${targetStr}T23:59:59.999+07:00`);

  // --- VALIDASI IZIN GANDA ---
  // Cek apakah santri sudah memiliki izin yang overlap (aktif) di rentang tanggal ini
  const existingIzin = await db.select().from(perizinanSantri)
    .where(
      and(
        eq(perizinanSantri.idSantri, idSantri),
        gte(perizinanSantri.tanggalSelesai, startDate),
        lte(perizinanSantri.tanggalMulai, endDate)
      )
    );
  
  if (existingIzin.length > 0) {
    return { success: false, message: "Anda sudah mengajukan izin hari ini. Silakan coba lagi besok untuk menghindari data ganda." };
  }

  let buktiUrl = null;
  if (buktiFile && buktiFile.size > 0) {
    try {
      const buffer = Buffer.from(await buktiFile.arrayBuffer());
      
      const uploadResult = await new Promise<UploadApiResponse>((resolve, reject) => {
        cloudinary.uploader.upload_stream(
          { folder: "izin_santri" },
          (error, result) => {
            if (error || !result) reject(error || new Error("Unknown upload error"));
            else resolve(result);
          }
        ).end(buffer);
      });

      buktiUrl = uploadResult.secure_url;
    } catch (e) {
      console.error("Gagal mengunggah bukti ke Cloudinary:", e);
    }
  }

  // Insert to perizinan_santri
  await db.insert(perizinanSantri).values({
    id: uuidv4(),
    idSantri,
    kategori,
    keterangan,
    tanggalMulai: startDate,
    tanggalSelesai: endDate,
    buktiUrl,
    waktuPengajuan: rawNow
  });

  // Loop through days from start to end and create an array for batch insert
  let current = new Date(startDate);
  const batchData = [];
  while (current <= endDate) {
    batchData.push({
      id: uuidv4(),
      idSantri,
      waktuScan: new Date(current),
      metodeScan: 'Portal Ortu',
      jenisAbsen: 'masuk',
      statusKehadiran: kategori.toLowerCase()
    });
    current.setDate(current.getDate() + 1);
  }

  // Execute batch insert in a single query
  if (batchData.length > 0) {
    await db.insert(absensi).values(batchData);
  }

  // -------------------------------------------------------------
  // Fonnte API Messaging for Izin
  // -------------------------------------------------------------
  const [santriData] = await db.select().from(santri).where(eq(santri.id, idSantri));
  if (santriData) {
    const [halaqohData] = santriData.idHalaqoh 
      ? await db.select().from(halaqoh).where(eq(halaqoh.id, santriData.idHalaqoh)) 
      : [null];

    const payload = {
      namaSantri: santriData.namaLengkap,
      nis: santriData.nomorInduk || "-",
      waktu: formatTimeID(new Date()),
      tanggal: formatDateID(new Date()),
      halaqah: halaqohData ? halaqohData.namaHalaqoh : "Belum Ada Halaqoh",
      keterangan: `${kategori} - ${keterangan} (${jumlahHari} Hari)`
    };

    // 1. Keterangan Izin ke Orang Tua
    await sendTemplatedMessage(santriData.kontakOrtu, "izin_ortu", payload);

    // 2. Info Izin ke Admin
    const [humas] = await db.select().from(pengaturanHumas).limit(1);
    if (humas && humas.nomorAdmin && humas.isAktif) {
      await sendTemplatedMessage(humas.nomorAdmin, "izin_admin", payload);
    }

    // 3. Info Izin ke Guru
    if (halaqohData && halaqohData.kontakPengajar) {
      await sendTemplatedMessage(halaqohData.kontakPengajar, "izin_guru", payload);
    }
  }
  
  await logAdminNotification({
    kategori: "perizinan",
    judul: `Pengajuan ${kategori} Baru`,
    pesan: `${santriData?.namaLengkap || "Santri"} mengajukan ${kategori.toLowerCase()} selama ${jumlahHari} hari melalui Portal Orang Tua.`,
    tautan: "/laporan-absensi/perizinan",
    idCabang: santriData?.idCabang || null,
  });

  revalidatePath("/laporan-absensi");
  revalidatePath("/laporan-absensi/perizinan");

  return { success: true, message: "Pengajuan izin berhasil" };
}

export async function getRiwayatIzin(idSantri: string) {
  const session = await getOrtuSession();
  if (!session || session.id !== idSantri) return [];
  return await db.select()
    .from(perizinanSantri)
    .where(eq(perizinanSantri.idSantri, session.id))
    .orderBy(desc(perizinanSantri.waktuPengajuan));
}

export async function updateFotoProfil(idSantri: string, formData: FormData): Promise<{success: boolean, message: string, url?: string}> {
  const session = await getOrtuSession();
  if (!session || session.id !== idSantri) {
    return { success: false, message: "Akses ditolak." };
  }

  const fotoFile = formData.get("fotoFile") as File | null;
  if (!fotoFile || fotoFile.size === 0) return { success: false, message: "File kosong" };

  try {
    const buffer = Buffer.from(await fotoFile.arrayBuffer());
    
    const uploadResult = await new Promise<UploadApiResponse>((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        { folder: "profil_santri" },
        (error, result) => {
          if (error || !result) reject(error || new Error("Unknown upload error"));
          else resolve(result);
        }
      ).end(buffer);
    });

    const newUrl = uploadResult.secure_url;
    await db.update(santri).set({ urlFotoWajah: newUrl }).where(eq(santri.id, session.id));
    revalidatePath("/portal-ortu");
    revalidatePath("/portal-ortu/profil");
    return { success: true, message: "Foto profil berhasil diperbarui", url: newUrl };
  } catch (error) {
    console.error("Upload error:", error);
    return { success: false, message: "Gagal mengunggah foto profil" };
  }
}

export async function resetFotoProfil(idSantri: string): Promise<{success: boolean, message: string}> {
  const session = await getOrtuSession();
  if (!session || session.id !== idSantri) {
    return { success: false, message: "Akses ditolak." };
  }

  try {
    // Optionally delete from cloudinary if it's a cloudinary URL, but we can skip it to be safe 
    // or if we had a specific function. We'll just reset DB.
    await db.update(santri).set({ urlFotoWajah: null }).where(eq(santri.id, session.id));
    revalidatePath("/portal-ortu");
    revalidatePath("/portal-ortu/profil");
    return { success: true, message: "Foto profil direset ke default" };
  } catch (error) {
    return { success: false, message: "Gagal mereset foto profil" };
  }
}


// --- MUTABAAH ACTIONS ---











export async function getMutabaahOrtuData() {
  const sessionSantri = await getOrtuSession();
  if (!sessionSantri) return null;
  const { getTenantLockedFeaturesById } = await import("@/lib/tenant");
  const { isFeatureLocked } = await import("@/lib/features");
  const lockedFeatures = await getTenantLockedFeaturesById(sessionSantri.idCabang);
  if (isFeatureLocked(lockedFeatures, "mutabaah.riwayat")) {
    return null;
  }
  const santriId = sessionSantri.id;

  try {
    const [santriData] = await db.select({
      id: santri.id,
      namaLengkap: santri.namaLengkap,
      nomorInduk: santri.nomorInduk,
      idHalaqoh: santri.idHalaqoh,
      namaHalaqoh: halaqoh.namaHalaqoh
    })
    .from(santri)
    .leftJoin(halaqoh, eq(santri.idHalaqoh, halaqoh.id))
    .where(eq(santri.id, santriId));

    if (!santriData) return null;

    const now = new Date();
    const wibToday = getWibDateParts(now);
    const dayOfWeek = getWibDayOfWeek(wibToday.isoDateString);
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

    const holidayCtx = await loadHolidayContext();
    const holidayReason = getHolidayReasonAtInstant(holidayCtx, now, {
      idHalaqoh: santriData.idHalaqoh,
      isGuru: false,
    });

    const isInputMandiriAktif = isWeekend || Boolean(holidayReason);
    const alasanLiburMandiri = holidayReason || (isWeekend ? "Akhir Pekan (Sabtu/Ahad)" : null);

    const riwayat = await db.select()
      .from(mutabaahSetoran)
      .where(eq(mutabaahSetoran.idSantri, santriId))
      .orderBy(desc(mutabaahSetoran.tanggal), desc(mutabaahSetoran.waktuDibuat))
      .limit(100);

    return { profil: santriData, riwayat, isInputMandiriAktif, alasanLiburMandiri };
  } catch (err: unknown) {
    return null;
  }
}

export async function tandaiTelahDilihat(idSetoran: string, catatanOrtu: string) {
  const sessionSantri = await getOrtuSession();
  if (!sessionSantri) return { success: false, message: "Akses ditolak" };
  const { getTenantLockedFeaturesById } = await import("@/lib/tenant");
  const { isFeatureLocked } = await import("@/lib/features");
  const lockedFeatures = await getTenantLockedFeaturesById(sessionSantri.idCabang);
  if (isFeatureLocked(lockedFeatures, "mutabaah.riwayat")) {
    return { success: false, message: "Fitur mutaba'ah dikunci pada paket lembaga Anda." };
  }
  const santriId = sessionSantri.id;

  try {
    await db.update(mutabaahSetoran)
      .set({ isSeenByOrtu: true, catatanOrtu })
      .where(and(eq(mutabaahSetoran.id, idSetoran), eq(mutabaahSetoran.idSantri, santriId)));
    
    revalidatePath("/portal-ortu/mutabaah");
    return { success: true, message: "Berhasil ditandai" };
  } catch (err: unknown) {
    if (err instanceof Error) return { success: false, message: err.message };
    return { success: false, message: "Terjadi kesalahan internal" };
  }
}

export async function tambahSetoranLiburOrtu(jenis: 'mengaji' | 'hafalan', capaian: string, tanggal: string) {
  const sessionSantri = await getOrtuSession();
  if (!sessionSantri) return { success: false, message: "Akses ditolak" };
  const { getTenantLockedFeaturesById } = await import("@/lib/tenant");
  const { isFeatureLocked } = await import("@/lib/features");
  const lockedFeatures = await getTenantLockedFeaturesById(sessionSantri.idCabang);
  if (isFeatureLocked(lockedFeatures, "mutabaah.riwayat")) {
    return { success: false, message: "Fitur mutaba'ah dikunci pada paket lembaga Anda." };
  }
  const santriId = sessionSantri.id;

  const now = new Date();
  const wibToday = getWibDateParts(now);
  const dayOfWeek = getWibDayOfWeek(wibToday.isoDateString);
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

  const holidayCtx = await loadHolidayContext();
  const holidayReason = getHolidayReasonAtInstant(holidayCtx, now, {
    idHalaqoh: sessionSantri.idHalaqoh,
    isGuru: false,
  });

  if (!isWeekend && !holidayReason) {
    return {
      success: false,
      message: "Input mandiri hanya dibuka saat hari libur, Mode Sleep, atau akhir pekan (Sabtu & Ahad).",
    };
  }

  try {
    await db.insert(mutabaahSetoran).values({
      id: uuidv4(),
      idSantri: santriId,
      inputOleh: 'ortu',
      jenis,
      capaian: capaian.trim(),
      tanggal,
      isSeenByOrtu: true, // Otomatis checked karena ortu yang input
      waktuDibuat: now
    });

    revalidatePath("/portal-ortu/mutabaah");
    revalidatePath("/dashboard/mutabaah");
    revalidatePath("/dashboard/mutabaah-progress");
    return { success: true, message: "Setoran mandiri berhasil disimpan" };
  } catch (err: unknown) {
    if (err instanceof Error) return { success: false, message: err.message };
    return { success: false, message: "Terjadi kesalahan internal" };
  }
}

