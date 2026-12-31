"use server";

import { db } from "@/db";
import { programDonasi, transaksiDonasi, santri } from "@/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { revalidatePath } from "next/cache";
import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import { getOrtuSession } from "../../actions";
import { logAdminNotification } from "@/lib/admin-notifications";
import { isFeatureLocked } from "@/lib/features";
import { getTenantLockedFeaturesById } from "@/lib/tenant";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export async function getProgramDonasiAktif() {
  const session = await getOrtuSession();
  if (!session) return { success: false, message: "Akses ditolak" };
  const locked = await getTenantLockedFeaturesById(session.idCabang);
  if (isFeatureLocked(locked, "keuangan.wakaf")) {
    return { success: false, message: "Fitur wakaf tidak aktif pada paket lembaga Anda." };
  }
  try {
    const programs = await db.select()
      .from(programDonasi)
      .where(
        session.idCabang
          ? and(eq(programDonasi.isAktif, true), eq(programDonasi.idCabang, session.idCabang))
          : eq(programDonasi.isAktif, true)
      )
      .orderBy(desc(programDonasi.waktuDibuat));
    return { success: true, data: programs };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function getDetailProgramDonasi(id: string) {
  const session = await getOrtuSession();
  if (!session) return { success: false, message: "Akses ditolak" };
  const locked = await getTenantLockedFeaturesById(session.idCabang);
  if (isFeatureLocked(locked, "keuangan.wakaf")) {
    return { success: false, message: "Fitur wakaf tidak aktif pada paket lembaga Anda." };
  }
  try {
    const pArr = await db
      .select()
      .from(programDonasi)
      .where(
        session.idCabang
          ? and(eq(programDonasi.id, id), eq(programDonasi.idCabang, session.idCabang))
          : eq(programDonasi.id, id)
      );
    if (pArr.length === 0) return { success: false, message: "Program tidak ditemukan" };
    
    // Get list donatur terbaru (hanya yang sudah terverifikasi)
    const donaturs = await db.select({
      nominal: transaksiDonasi.nominal,
      isAnonim: transaksiDonasi.isAnonim,
      doa: transaksiDonasi.doa,
      waktuDibuat: transaksiDonasi.waktuDibuat,
      namaSantri: santri.namaLengkap
    })
    .from(transaksiDonasi)
    .leftJoin(santri, eq(transaksiDonasi.idSantri, santri.id))
    .where(and(eq(transaksiDonasi.idProgram, id), eq(transaksiDonasi.status, 'terverifikasi')))
    .orderBy(desc(transaksiDonasi.waktuDibuat))
    .limit(10);

    return { success: true, data: pArr[0], donaturs };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function buatTransaksiDonasi(formData: FormData) {
  const session = await getOrtuSession();
  const idProgram = String(formData.get("idProgram") || "").trim();
  const idSantri = String(formData.get("idSantri") || "").trim();
  const nominal = Math.floor(Number(formData.get("nominal")));
  const isAnonim = String(formData.get("isAnonim")) === "true";
  const doa = String(formData.get("doa") || "").trim();
  const atasNamaPengirim = String(formData.get("atasNamaPengirim") || "").trim();
  const jamTransfer = String(formData.get("jamTransfer") || "").trim();
  const buktiFile = formData.get("buktiFile") as File | null;

  if (!session || session.id !== idSantri) {
    return { success: false, message: "Akses ditolak." };
  }
  const locked = await getTenantLockedFeaturesById(session.idCabang);
  if (isFeatureLocked(locked, "keuangan.wakaf")) {
    return { success: false, message: "Fitur wakaf tidak aktif pada paket lembaga Anda." };
  }
  if (!Number.isFinite(nominal) || nominal < 5000) {
    return { success: false, message: "Minimal nominal wakaf adalah Rp 5.000." };
  }
  if (atasNamaPengirim.length < 2) {
    return { success: false, message: "Atas nama pengirim wajib diisi (minimal 2 karakter)." };
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(jamTransfer)) {
    return { success: false, message: "Jam transfer berhasil wajib diisi dengan format HH:mm:ss WIB." };
  }

  try {
    const pArr = await db
      .select()
      .from(programDonasi)
      .where(
        session.idCabang
          ? and(eq(programDonasi.id, idProgram), eq(programDonasi.idCabang, session.idCabang))
          : eq(programDonasi.id, idProgram)
      );
    if (pArr.length === 0) return { success: false, message: "Program tidak ditemukan" };
    if (!pArr[0].isAktif) return { success: false, message: "Program donasi sudah ditutup" };

    let buktiUrl: string | null = null;
    if (buktiFile && buktiFile.size > 0) {
      const buffer = Buffer.from(await buktiFile.arrayBuffer());
      const uploadResult = await new Promise<UploadApiResponse>((resolve, reject) => {
        cloudinary.uploader.upload_stream(
          { folder: "bukti_tf_donasi" },
          (error, result) => {
            if (error || !result) reject(error || new Error("Unknown upload error"));
            else resolve(result);
          }
        ).end(buffer);
      });
      buktiUrl = uploadResult.secure_url;
    }

    const newId = uuidv4();
    await db.insert(transaksiDonasi).values({
      id: newId,
      idProgram,
      idSantri: session.id,
      nominal,
      metode: 'QRIS',
      status: 'menunggu',
      isAnonim,
      doa,
      atasNamaPengirim,
      jamTransfer,
      buktiUrl,
      waktuDibuat: new Date()
    });

    await logAdminNotification({
      kategori: "keuangan",
      judul: "Donasi / Wakaf Menunggu Verifikasi",
      pesan: `Wali ${session.namaLengkap} mengajukan donasi Rp ${new Intl.NumberFormat("id-ID").format(nominal)} untuk "${pArr[0].judul}" a.n. ${atasNamaPengirim} jam ${jamTransfer} WIB.`,
      tautan: "/admin-keuangan/donasi",
      idCabang: session.idCabang || null,
    });

    revalidatePath("/portal-ortu/donasi");
    return { success: true, data: newId, message: "Transaksi berhasil dibuat" };
  } catch (err: unknown) {
    return { success: false, message: err instanceof Error ? err.message : "Gagal menyimpan donasi" };
  }
}
