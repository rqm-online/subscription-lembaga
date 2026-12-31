"use server";

import { db } from "@/db";
import { cabang, keuanganKas, keuanganTabungan, keuanganTopup, santri, pengaturanKeuangan, keuanganInfaq, notifikasiPortal } from "@/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import { redirect } from "next/navigation";
import { v2 as cloudinary, UploadApiResponse } from "cloudinary";
import { getOrtuSession } from "../../actions";
import { logAdminNotification } from "@/lib/admin-notifications";
import { getWibDateParts } from "@/lib/date";
import { getTenantBasePathFromHeaders } from "@/lib/tenant-context";
import { areAllFeaturesLocked, PORTAL_ORTU_KEUANGAN_FEATURES } from "@/lib/features";
import { getTenantLockedFeaturesById } from "@/lib/tenant";

function findEarliestUnpaidPeriod(
  paidRows: { bulan: number; tahun: number }[],
  startBulan: number,
  startTahun: number
): { bulan: number; tahun: number } {
  const paidSet = new Set(paidRows.map((r) => `${r.tahun}-${String(r.bulan).padStart(2, "0")}`));
  let y = startTahun;
  let m = startBulan;
  // Cari bulan pertama yang belum lunas (maksimal iterasi 120 bulan ke depan agar aman)
  for (let i = 0; i < 120; i++) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    if (!paidSet.has(key)) {
      return { bulan: m, tahun: y };
    }
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return { bulan: m, tahun: y };
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

async function getOrtuSantriId() {
  const basePath = await getTenantBasePathFromHeaders();
  const session = await getOrtuSession();
  if (!session) {
    redirect(`${basePath}/portal-ortu/login`);
  }
  const lockedFeatures = await getTenantLockedFeaturesById(session.idCabang);
  if (areAllFeaturesLocked(lockedFeatures, PORTAL_ORTU_KEUANGAN_FEATURES)) {
    throw new Error("Fitur keuangan dikunci pada paket lembaga Anda.");
  }
  return session.id;
}

export async function getKeuanganData() {
  const basePath = await getTenantBasePathFromHeaders();
  const idSantri = await getOrtuSantriId();

  const [santriData] = await db.select({
    idCabang: santri.idCabang,
    saldoTabungan: santri.saldoTabungan,
    idKeluarga: santri.idKeluarga,
    adaSaudara: santri.adaSaudara,
    tanggalAktif: santri.tanggalAktif,
  }).from(santri).where(eq(santri.id, idSantri));

  if (!santriData) {
    redirect(`${basePath}/portal-ortu/login`);
  }

  // Konsisten dengan kasir admin: diskon saudara berlaku jika punya idKeluarga atau tanda adaSaudara dan tarif saudara > 0
  const isSaudara = Boolean(santriData.idKeluarga || santriData.adaSaudara);

  const configs = santriData.idCabang
    ? await db.select().from(pengaturanKeuangan).where(eq(pengaturanKeuangan.idCabang, santriData.idCabang))
    : await db.select().from(pengaturanKeuangan);
  const kasConf = configs.find(c => (c.kode || "").startsWith("KAS_BULANAN") || c.namaPembayaran.toLowerCase().includes("kas"));
  const infaqConf = configs.find(c => (c.kode || "").startsWith("INFAQ_BULANAN") || c.namaPembayaran.toLowerCase().includes("infaq"));

  const tenantPayment = santriData.idCabang
    ? await db
        .select({
          qrisStaticPayload: cabang.qrisStaticPayload,
          namaBank: cabang.namaBank,
          nomorRekening: cabang.nomorRekening,
          atasNamaRekening: cabang.atasNamaRekening,
        })
        .from(cabang)
        .where(eq(cabang.id, santriData.idCabang))
        .limit(1)
        .then((rows) => rows[0] || null)
    : null;

  const tagihanKas = (isSaudara && (kasConf?.nominalSaudara || 0) > 0) ? (kasConf?.nominalSaudara || 0) : (kasConf?.nominalDefault || 0);
  const tagihanInfaq = (isSaudara && (infaqConf?.nominalSaudara || 0) > 0) ? (infaqConf?.nominalSaudara || 0) : (infaqConf?.nominalDefault || 0);

  const riwayatTabungan = await db.select()
    .from(keuanganTabungan)
    .where(eq(keuanganTabungan.idSantri, idSantri))
    .orderBy(desc(keuanganTabungan.tanggal));

  const riwayatKas = await db.select()
    .from(keuanganKas)
    .where(eq(keuanganKas.idSantri, idSantri))
    .orderBy(desc(keuanganKas.tahun), desc(keuanganKas.bulan));
    
  const riwayatInfaq = await db.select()
    .from(keuanganInfaq)
    .where(eq(keuanganInfaq.idSantri, idSantri))
    .orderBy(desc(keuanganInfaq.tahun), desc(keuanganInfaq.bulan));

  const topupHistory = await db.select()
    .from(keuanganTopup)
    .where(eq(keuanganTopup.idSantri, idSantri))
    .orderBy(desc(keuanganTopup.tanggalAjuan));

  // Titik awal tagihan per jenis: utamakan pengaturan Admin (mulaiBulan & mulaiTahun),
  // fallback ke tanggalAktif santri jika valid, atau bulan berjalan WIB.
  const wibNow = getWibDateParts();
  const resolveStartPeriod = (conf?: { mulaiBulan: number | null; mulaiTahun: number | null }) => {
    if (conf?.mulaiBulan && conf?.mulaiTahun && conf.mulaiBulan >= 1 && conf.mulaiBulan <= 12 && conf.mulaiTahun >= 2020) {
      return { bulan: conf.mulaiBulan, tahun: conf.mulaiTahun };
    }
    let b = wibNow.month;
    let y = wibNow.year;
    if (santriData.tanggalAktif && /^\d{4}-\d{2}-\d{2}$/.test(santriData.tanggalAktif)) {
      const [ty, tm] = santriData.tanggalAktif.split("-").map(Number);
      if (ty >= 2026 && tm >= 1 && tm <= 12) {
        if (ty < y || (ty === y && tm <= b)) {
          y = ty;
          b = tm;
        }
      }
    }
    return { bulan: b, tahun: y };
  };

  const startKas = resolveStartPeriod(kasConf);
  const startInfaq = resolveStartPeriod(infaqConf);

  const kasDb = await db.select().from(keuanganKas).where(and(eq(keuanganKas.idSantri, idSantri), eq(keuanganKas.status, 'lunas'))).orderBy(desc(keuanganKas.tahun), desc(keuanganKas.bulan));
  const infaqDb = await db.select().from(keuanganInfaq).where(and(eq(keuanganInfaq.idSantri, idSantri), eq(keuanganInfaq.status, 'lunas'))).orderBy(desc(keuanganInfaq.tahun), desc(keuanganInfaq.bulan));

  // Cari bulan PERTAMA yang belum lunas agar tunggakan yang terlewati tetap terdeteksi
  const nextKas = findEarliestUnpaidPeriod(kasDb, startKas.bulan, startKas.tahun);
  const nextInfaq = findEarliestUnpaidPeriod(infaqDb, startInfaq.bulan, startInfaq.tahun);

  const nextBulanKas = nextKas.bulan;
  const nextTahunKas = nextKas.tahun;
  const nextBulanInfaq = nextInfaq.bulan;
  const nextTahunInfaq = nextInfaq.tahun;

  return {
    saldo: santriData.saldoTabungan || 0,
    tagihanKas,
    tagihanInfaq,
    riwayatTabungan,
    riwayatKas,
    riwayatInfaq,
    topupHistory,
    nextBulanKas,
    nextTahunKas,
    nextBulanInfaq,
    nextTahunInfaq,
    lastBulanKas: kasDb[0]?.bulan || null,
    lastTahunKas: kasDb[0]?.tahun || null,
    lastBulanInfaq: infaqDb[0]?.bulan || null,
    lastTahunInfaq: infaqDb[0]?.tahun || null,
    paymentConfig: {
      qrisStaticPayload: tenantPayment?.qrisStaticPayload || null,
      namaBank: tenantPayment?.namaBank || null,
      nomorRekening: tenantPayment?.nomorRekening || null,
      atasNamaRekening: tenantPayment?.atasNamaRekening || null,
    },
  };
}

export async function submitPendingUnifiedPayment(formData: FormData) {
  const idSantri = await getOrtuSantriId();
  
  const rawTabungan = Number(formData.get("tabunganNominal"));
  const rawKas = Number(formData.get("kasNominal"));
  const rawInfaq = Number(formData.get("infaqNominal"));
  const atasNamaPengirim = String(formData.get("atasNamaPengirim") || "").trim();
  const jamTransfer = String(formData.get("jamTransfer") || "").trim();

  const tabunganNominal = Number.isFinite(rawTabungan) ? Math.floor(rawTabungan) : 0;
  const kasNominal = Number.isFinite(rawKas) ? Math.floor(rawKas) : 0;
  const infaqNominal = Number.isFinite(rawInfaq) ? Math.floor(rawInfaq) : 0;

  if (tabunganNominal < 0 || kasNominal < 0 || infaqNominal < 0) {
    throw new Error("Nominal pembayaran tidak valid");
  }
  if (tabunganNominal + kasNominal + infaqNominal <= 0) {
    throw new Error("Total nominal pembayaran harus lebih dari 0");
  }
  if (atasNamaPengirim.length < 2) {
    throw new Error("Atas nama pengirim wajib diisi (minimal 2 karakter)");
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(jamTransfer)) {
    throw new Error("Jam transfer berhasil wajib diisi dengan format HH:mm:ss WIB");
  }

  const bulanKas = Number(formData.get("bulanKas")) || 0;
  const tahunKas = Number(formData.get("tahunKas")) || 0;
  const bulanInfaq = Number(formData.get("bulanInfaq")) || 0;
  const tahunInfaq = Number(formData.get("tahunInfaq")) || 0;

  if (kasNominal > 0 && (bulanKas < 1 || bulanKas > 12 || tahunKas < 2000)) {
    throw new Error("Bulan/tahun tagihan kas tidak valid");
  }
  if (infaqNominal > 0 && (bulanInfaq < 1 || bulanInfaq > 12 || tahunInfaq < 2000)) {
    throw new Error("Bulan/tahun tagihan infaq tidak valid");
  }

  const metode = (formData.get("metode") as string) || '';
  const buktiFile = formData.get("buktiFile") as File | null;

  const totalNominal = tabunganNominal + kasNominal + infaqNominal;

  const [s] = await db.select().from(santri).where(eq(santri.id, idSantri));
  if (!s) throw new Error("Santri tidak ditemukan");

  let buktiUrl = null;
  if (buktiFile && buktiFile.size > 0) {
    try {
      const buffer = Buffer.from(await buktiFile.arrayBuffer());
      const uploadResult = await new Promise<UploadApiResponse>((resolve, reject) => {
        cloudinary.uploader.upload_stream(
          { folder: "bukti_tf" },
          (error: any, result: any) => {
            if (error || !result) reject(error || new Error("Unknown upload error"));
            else resolve(result);
          }
        ).end(buffer);
      });
      buktiUrl = uploadResult.secure_url;
    } catch (e) {
      console.error("Gagal mengunggah bukti ke Cloudinary:", e);
      throw new Error("Gagal mengunggah bukti transfer");
    }
  }

  let jenisArr = [];
  if (tabunganNominal > 0) jenisArr.push(`tabungan:${tabunganNominal}`);
  if (kasNominal > 0) jenisArr.push(`kas:${kasNominal}:${bulanKas}-${tahunKas}`);
  if (infaqNominal > 0) jenisArr.push(`infaq:${infaqNominal}:${bulanInfaq}-${tahunInfaq}`);

  await db.transaction(async (tx) => {
    // 1. Catat transaksi gateway PENDING (Menunggu verifikasi admin)
    await tx.insert(keuanganTopup).values({
      id: uuidv4(),
      idSantri,
      nominal: totalNominal,
      metode,
      status: 'pending',
      tanggalAjuan: new Date(),
      jenisPembayaran: jenisArr.join(','),
      angkaUnik: 0,
      atasNamaPengirim,
      jamTransfer,
      buktiUrl,
      // bulanTarget dan tahunTarget dikosongkan karena sudah ada di jenisPembayaran (jika digabung)
      bulanTarget: null,
      tahunTarget: null
    });

    await tx.insert(notifikasiPortal).values({
      id: uuidv4(),
      idSantri,
      judul: 'Pembayaran Menunggu Verifikasi',
      isi: `Terima kasih, pembayaran Anda sebesar Rp ${new Intl.NumberFormat('id-ID').format(tabunganNominal + kasNominal + infaqNominal)} telah diajukan dan sedang menunggu verifikasi admin.`,
      jenis: 'pembayaran',
      isRead: false,
      tanggal: new Date()
    });
  });

  const jenisBagian: string[] = [];
  if (tabunganNominal > 0) jenisBagian.push("Tabungan");
  if (kasNominal > 0) jenisBagian.push("Kas");
  if (infaqNominal > 0) jenisBagian.push("Infaq");
  await logAdminNotification({
    kategori: "keuangan",
    judul: "Ajuan Pembayaran / Top-Up Baru",
    pesan: `Wali ${s.namaLengkap} mengirim ajuan ${jenisBagian.join(" + ") || "Pembayaran"} sebesar Rp ${new Intl.NumberFormat("id-ID").format(totalNominal)} (${metode || "Transfer"}) a.n. ${atasNamaPengirim} jam ${jamTransfer} WIB.`,
    tautan: "/admin-keuangan/top-up",
    idCabang: s.idCabang || null,
  });

  revalidatePath("/portal-ortu/keuangan");
}
