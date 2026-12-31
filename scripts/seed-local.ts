import "dotenv/config";
import { db } from "../src/db";
import {
  account,
  cabang,
  guru,
  halaqoh,
  pengaturanAbsensiGlobal,
  pengaturanHariAktif,
  pengaturanProfil,
  riwayatLangganan,
  santri,
  user,
} from "../src/db/schema";
import { eq } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { hashPassword } from "better-auth/crypto";

async function main() {
  const now = new Date();

  // 1. Pastikan lembaga default ada
  let [lembaga] = await db
    .select()
    .from(cabang)
    .where(eq(cabang.slug, "rq-mujaddid"))
    .limit(1);

  if (!lembaga) {
    const idLembaga = uuidv4();
    await db.insert(cabang).values({
      id: idLembaga,
      namaCabang: "Rumah Qur'an Mujaddid",
      slug: "rq-mujaddid",
      jenisLembaga: "RQ",
      alamat: "Garut, Jawa Barat",
      isAktif: true,
      fiturTerkunci: "[]",
      tipeLisensi: "lifetime",
      paketNama: "Jual Putus (Full Paket)",
      hargaLisensi: 0,
      tanggalMulaiLangganan: now,
      createdAt: now,
    });

    await db.insert(pengaturanProfil).values({
      id: uuidv4(),
      idCabang: idLembaga,
      namaRumahQuran: "Rumah Qur'an Mujaddid",
      passwordAbsensi: "123456",
      isPsbAktif: true,
      isCountdownAktif: false,
    });

    const days = [
      { key: "senin", label: "Senin", aktif: true },
      { key: "selasa", label: "Selasa", aktif: true },
      { key: "rabu", label: "Rabu", aktif: true },
      { key: "kamis", label: "Kamis", aktif: true },
      { key: "jumat", label: "Jumat", aktif: true },
      { key: "sabtu", label: "Sabtu", aktif: true },
      { key: "minggu", label: "Minggu", aktif: false },
    ];
    await db.insert(pengaturanHariAktif).values(
      days.map((d) => ({
        id: `${idLembaga}_${d.key}`,
        idCabang: idLembaga,
        hari: d.label,
        isAktif: d.aktif,
      }))
    );

    await db.insert(pengaturanAbsensiGlobal).values({
      id: uuidv4(),
      idCabang: idLembaga,
      isAutoAlpaAktif: false,
      isAudioMasukAktif: true,
      isAudioPulangAktif: true,
      isAudioGagalAktif: true,
      isSleepAktif: false,
      sleepTermasukGuru: true,
    });

    await db.insert(riwayatLangganan).values({
      id: uuidv4(),
      idCabang: idLembaga,
      tipeLisensi: "lifetime",
      paketNama: "Jual Putus (Default)",
      nominal: 0,
      periodeMulai: now,
      catatan: "Seed awal lokal",
      createdAt: now,
    });

    const idGuru = uuidv4();
    await db.insert(guru).values({
      id: idGuru,
      idCabang: idLembaga,
      nip: "G001",
      namaLengkap: "Ustadz Ahmad Fauzan",
      kontakWa: "081234567890",
      kodeQr: "QR-G001",
      statusAktif: true,
      isGuruPrivat: true,
      tanggalMasuk: now,
    });

    const idHalaqoh = uuidv4();
    await db.insert(halaqoh).values({
      id: idHalaqoh,
      idCabang: idLembaga,
      namaHalaqoh: "Halaqoh Al-Fatih",
      namaPengajar: "Ustadz Ahmad Fauzan",
      kontakPengajar: "081234567890",
      idGuru,
    });

    await db.insert(santri).values({
      id: uuidv4(),
      idCabang: idLembaga,
      nomorInduk: "02600001",
      namaLengkap: "Muhammad Fatih",
      idHalaqoh,
      kontakOrtu: "081298765432",
      kodeQr: "QR-02600001",
      statusSantri: "aktif",
      saldoTabungan: 50000,
    });

    [lembaga] = await db.select().from(cabang).where(eq(cabang.id, idLembaga)).limit(1);
    console.log("[SEED] Lembaga default + data contoh berhasil dibuat.");
  }

  // 2. Akun Superadmin
  const superadminEmail = "superadmin@rumahquran.com";
  const [existingSuper] = await db
    .select()
    .from(user)
    .where(eq(user.email, superadminEmail))
    .limit(1);

  if (!existingSuper) {
    const uid = uuidv4();
    const hashed = await hashPassword("superadmin123");
    await db.insert(user).values({
      id: uid,
      name: "Pemilik Sistem (Superadmin)",
      email: superadminEmail,
      emailVerified: true,
      role: "superadmin",
      idCabang: null,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(account).values({
      id: uuidv4(),
      accountId: uid,
      providerId: "credential",
      userId: uid,
      password: hashed,
      createdAt: now,
      updatedAt: now,
    });
    console.log("[SEED] Akun Superadmin dibuat: superadmin@rumahquran.com / superadmin123");
  }

  // 3. Akun Admin Lembaga Default
  const adminEmail = "admin@rumahquran.com";
  const [existingAdmin] = await db
    .select()
    .from(user)
    .where(eq(user.email, adminEmail))
    .limit(1);

  if (!existingAdmin && lembaga) {
    const uid = uuidv4();
    const hashed = await hashPassword("admin123");
    await db.insert(user).values({
      id: uid,
      name: "Admin Rumah Qur'an Mujaddid",
      email: adminEmail,
      emailVerified: true,
      role: "admin_cabang",
      idCabang: lembaga.id,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(account).values({
      id: uuidv4(),
      accountId: uid,
      providerId: "credential",
      userId: uid,
      password: hashed,
      createdAt: now,
      updatedAt: now,
    });
    console.log("[SEED] Akun Admin Lembaga dibuat: admin@rumahquran.com / admin123");
  }

  console.log("Seed lokal selesai!");
}

main().catch((err) => {
  console.error("Seed lokal gagal:", err);
  process.exit(1);
});
