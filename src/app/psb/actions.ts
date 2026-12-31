"use server";

import { db } from "@/db";
import { pendaftar, pengaturanProfil, templatePesan } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { consumeRateLimit, getRequestIp } from "@/lib/rate-limit";
import { sendFonnteMessage, sendTemplatedMessage } from "@/lib/fonnte";
import { logAdminNotification } from "@/lib/admin-notifications";
import { formatDateID, formatTimeID } from "@/lib/date";
import { checkPublicTenantAvailability, resolvePublicTenant } from "@/lib/tenant-context";

type SubmitPSBInput = {
  namaLengkap: string;
  tempatLahir: string;
  tanggalLahir: string;
  jenisKelamin: string;
  alamatLengkap: string;
  isAlamatDomisiliSama: boolean;
  alamatDomisili: string;
  jenjangSekolah: string;
  jenjangSekolahLainnya?: string;
  namaSekolah: string;
  kelasSekolah: string;
  ikutLes: boolean;
  hariLes?: string;
  jamLesMulai?: string;
  jamLesSelesai?: string;
  namaAyah: string;
  pekerjaanAyah: string;
  pekerjaanAyahLainnya?: string;
  instansiAyah: string;
  namaIbu: string;
  pekerjaanIbu: string;
  pekerjaanIbuLainnya?: string;
  instansiIbu: string;
  kontakOrtu: string;
  sudahMengaji: boolean;
  bukuMengaji?: string;
  capaianMengaji?: string;
  sudahMenghafal: boolean;
  capaianHafalan?: string;
  sumberInfo?: string;
};

const psbSchema = z.object({
  namaLengkap: z.string().min(1).max(100),
  tempatLahir: z.string().min(1).max(100),
  tanggalLahir: z.string().min(1),
  jenisKelamin: z.string().min(1).max(20),
  alamatLengkap: z.string().min(1).max(500),
  isAlamatDomisiliSama: z.boolean(),
  alamatDomisili: z.string().max(500).optional().nullable(),
  jenjangSekolah: z.string().min(1).max(50),
  jenjangSekolahLainnya: z.string().max(100).optional().nullable(),
  namaSekolah: z.string().min(1).max(100),
  kelasSekolah: z.string().min(1).max(50),
  ikutLes: z.boolean(),
  hariLes: z.string().max(50).optional().nullable(),
  jamLesMulai: z.string().max(20).optional().nullable(),
  jamLesSelesai: z.string().max(20).optional().nullable(),
  namaAyah: z.string().min(1).max(100),
  pekerjaanAyah: z.string().min(1).max(100),
  pekerjaanAyahLainnya: z.string().max(100).optional().nullable(),
  instansiAyah: z.string().max(100).optional().nullable(),
  namaIbu: z.string().min(1).max(100),
  pekerjaanIbu: z.string().min(1).max(100),
  pekerjaanIbuLainnya: z.string().max(100).optional().nullable(),
  instansiIbu: z.string().max(100).optional().nullable(),
  kontakOrtu: z.string().min(1).max(20),
  sudahMengaji: z.boolean(),
  bukuMengaji: z.string().max(100).optional().nullable(),
  capaianMengaji: z.string().max(100).optional().nullable(),
  sudahMenghafal: z.boolean(),
  capaianHafalan: z.string().max(100).optional().nullable(),
  sumberInfo: z.string().max(255).optional().nullable(),
});

export async function submitPendaftaran(data: SubmitPSBInput, tenantSlug?: string | null) {
  const resolved = await resolvePublicTenant(tenantSlug);
  if (!resolved) {
    return {
      success: false,
      message: "Lembaga tidak ditemukan. Silakan daftar melalui tautan PSB resmi lembaga.",
    };
  }

  const availability = checkPublicTenantAvailability(resolved.tenant, "db.psb");
  if (!availability.allowed) {
    return { success: false, message: availability.message };
  }

  // 1. Rate Limiting (Anti Spam)
  const ip = await getRequestIp();
  const limitStatus = consumeRateLimit(`psb:${resolved.tenant.id}:${ip}`, 3, 600_000);
  if (!limitStatus.allowed) {
    return {
      success: false,
      message: `Terlalu banyak permintaan. Silakan coba lagi setelah ${Math.ceil(limitStatus.retryAfterSeconds / 60)} menit.`
    };
  }

  // 1b. Cek apakah PSB masih dibuka di server untuk lembaga ini
  const [profil] = await db
    .select()
    .from(pengaturanProfil)
    .where(eq(pengaturanProfil.idCabang, resolved.tenant.id))
    .limit(1);

  if (profil) {
    if (profil.isPsbAktif === false) {
      return { success: false, message: "Mohon maaf, pendaftaran santri (PSB) saat ini sedang ditutup." };
    }
    if (profil.isCountdownAktif && profil.batasWaktuPsb && new Date() > new Date(profil.batasWaktuPsb)) {
      return { success: false, message: "Mohon maaf, batas waktu pendaftaran santri (PSB) telah berakhir." };
    }
  }

  // 2. Server-side Validation (Anti Injection)
  const validationResult = psbSchema.safeParse(data);
  if (!validationResult.success) {
    console.error("Zod Validation Error:", validationResult.error.issues);
    return { success: false, message: "Data tidak valid atau mengandung karakter yang dilarang." };
  }

  const validData = validationResult.data;

  await db.insert(pendaftar).values({
    id: uuidv4(),
    idCabang: resolved.tenant.id,
    ...validData,
    alamatDomisili: validData.alamatDomisili || "",
    instansiAyah: validData.instansiAyah || "",
    instansiIbu: validData.instansiIbu || "",
    tanggalDaftar: new Date(),
  });

  // Kirim konfirmasi WhatsApp via template pesan otomatis PSB (psb_daftar_baru)
  let phone = validData.kontakOrtu.replace(/\D/g, '');
  if (phone.startsWith('0')) {
    phone = '62' + phone.substring(1);
  }
  const brandName = profil?.namaRumahQuran?.trim() || resolved.tenant.namaCabang;
  const now = new Date();

  try {
    const existingPsbTemplates = await db
      .select({ id: templatePesan.id })
      .from(templatePesan)
      .where(
        and(
          eq(templatePesan.idCabang, resolved.tenant.id),
          eq(templatePesan.jenisPesan, "psb_daftar_baru")
        )
      )
      .limit(1);

    if (existingPsbTemplates.length > 0) {
      await sendTemplatedMessage(phone, "psb_daftar_baru", {
        namaSantri: validData.namaLengkap,
        tanggal: formatDateID(now),
        waktu: formatTimeID(now),
        keterangan: validData.jenjangSekolah === "Lainnya"
          ? (validData.jenjangSekolahLainnya || "Calon Santri")
          : (validData.jenjangSekolah || "Calon Santri"),
        namaLembaga: brandName,
        idCabang: resolved.tenant.id,
      });
    } else {
      const fallbackMessage = `Assalamu'alaikum.\n\nTerima kasih sudah mendaftar di ${brandName}.\nSemua data atas nama ananda *${validData.namaLengkap}* sudah kami rekap dengan baik.\n\nMohon ditunggu informasi update melalui WhatsApp dari Admin kami.\n\n_Mohon simpan (save) nomor ini untuk menghindari pesan terdeteksi sebagai Spam._`;
      await sendFonnteMessage(phone, fallbackMessage, resolved.tenant.id);
    }
  } catch (e) {
    console.error('Failed to send WA message:', e);
  }

  await logAdminNotification({
    kategori: "santri_psb",
    judul: "Pendaftar PSB Baru",
    pesan: `${validData.namaLengkap} (${validData.jenjangSekolah || "Calon Santri"}) baru mendaftar via formulir PSB online.`,
    tautan: "/admin-psb",
    idCabang: resolved.tenant.id,
  });

  revalidatePath("/admin-psb");
  return { success: true };
}
