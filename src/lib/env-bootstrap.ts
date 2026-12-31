import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { db } from "@/db";
import {
  account,
  cabang,
  pengaturanAbsensiGlobal,
  pengaturanHariAktif,
  pengaturanProfil,
  user,
} from "@/db/schema";
import { slugifyLembagaName } from "@/lib/tenant";

export function normalizePengurusEmail(raw: string): string {
  const clean = raw.trim().toLowerCase().replace(/\s+/g, "");
  if (!clean) return "";
  return clean.includes("@") ? clean : `${clean}@rumahquran.com`;
}

let superadminCheckedKey: string | null = null;
let adminCheckedKey: string | null = null;

export async function ensureSuperadminFromEnv(): Promise<void> {
  const rawEmail = process.env.SUPERADMIN_EMAIL?.trim();
  const password = process.env.SUPERADMIN_PASSWORD?.trim();
  if (!rawEmail || !password || password.length < 6) return;

  const email = normalizePengurusEmail(rawEmail);
  if (!email) return;

  const cacheKey = `${email}:${password.length}`;
  if (superadminCheckedKey === cacheKey) return;

  try {
    const [existing] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email))
      .limit(1);

    if (existing) {
      const [existingAcc] = await db
        .select({ id: account.id })
        .from(account)
        .where(eq(account.userId, existing.id))
        .limit(1);
      if (!existingAcc) {
        const now = new Date();
        await db.insert(account).values({
          id: uuidv4(),
          accountId: existing.id,
          providerId: "credential",
          userId: existing.id,
          password: await hashPassword(password),
          createdAt: now,
          updatedAt: now,
        });
      }
      superadminCheckedKey = cacheKey;
      return;
    }

    const now = new Date();
    const uid = uuidv4();
    const hashed = await hashPassword(password);

    await db.transaction(async (tx) => {
      await tx.insert(user).values({
        id: uid,
        name: "Pemilik Sistem (Superadmin)",
        email,
        emailVerified: true,
        role: "superadmin",
        idCabang: null,
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(account).values({
        id: uuidv4(),
        accountId: uid,
        providerId: "credential",
        userId: uid,
        password: hashed,
        createdAt: now,
        updatedAt: now,
      });
    });

    superadminCheckedKey = cacheKey;
  } catch (err) {
    console.error("[ENV_BOOTSTRAP_SUPERADMIN_ERROR]", err);
  }
}

export async function ensureAdminPengurusFromEnv(): Promise<void> {
  const rawEmail = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (!rawEmail || !password || password.length < 6) return;

  const email = normalizePengurusEmail(rawEmail);
  if (!email) return;

  const cacheKey = `${email}:${password.length}`;
  if (adminCheckedKey === cacheKey) return;

  try {
    const [existing] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email))
      .limit(1);

    if (existing) {
      const [existingAcc] = await db
        .select({ id: account.id })
        .from(account)
        .where(eq(account.userId, existing.id))
        .limit(1);
      if (!existingAcc) {
        const now = new Date();
        await db.insert(account).values({
          id: uuidv4(),
          accountId: existing.id,
          providerId: "credential",
          userId: existing.id,
          password: await hashPassword(password),
          createdAt: now,
          updatedAt: now,
        });
      }
      adminCheckedKey = cacheKey;
      return;
    }

    const now = new Date();
    const adminName = process.env.ADMIN_NAME?.trim() || "Admin Pengurus";
    const defaultLembagaName =
      process.env.DEFAULT_LEMBAGA_NAME?.trim() || "Rumah Qur'an";
    const defaultSlug = slugifyLembagaName(
      process.env.DEFAULT_LEMBAGA_SLUG?.trim() || defaultLembagaName
    );

    const hashed = await hashPassword(password);

    await db.transaction(async (tx) => {
      // Pastikan ada minimal 1 lembaga aktif untuk ditautkan ke admin pengurus
      const [firstCabang] = await tx
        .select({ id: cabang.id })
        .from(cabang)
        .limit(1);

      let targetCabangId = firstCabang?.id;

      if (!targetCabangId) {
        targetCabangId = uuidv4();
        await tx.insert(cabang).values({
          id: targetCabangId,
          namaCabang: defaultLembagaName,
          slug: defaultSlug,
          jenisLembaga: "RQ",
          isAktif: true,
          fiturTerkunci: "[]",
          tipeLisensi: "lifetime",
          paketNama: "Utama",
          hargaLisensi: 0,
          tanggalMulaiLangganan: now,
          createdAt: now,
        });

        await tx.insert(pengaturanProfil).values({
          id: uuidv4(),
          idCabang: targetCabangId,
          namaRumahQuran: defaultLembagaName,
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
        await tx.insert(pengaturanHariAktif).values(
          days.map((d) => ({
            id: `${targetCabangId}_${d.key}`,
            idCabang: targetCabangId,
            hari: d.label,
            isAktif: d.aktif,
          }))
        );

        await tx.insert(pengaturanAbsensiGlobal).values({
          id: uuidv4(),
          idCabang: targetCabangId,
          isAutoAlpaAktif: false,
          isAudioMasukAktif: true,
          isAudioPulangAktif: true,
          isAudioGagalAktif: true,
          isSleepAktif: false,
          sleepTermasukGuru: true,
        });
      }

      const uid = uuidv4();
      await tx.insert(user).values({
        id: uid,
        name: adminName,
        email,
        emailVerified: true,
        role: "admin_cabang",
        idCabang: targetCabangId,
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(account).values({
        id: uuidv4(),
        accountId: uid,
        providerId: "credential",
        userId: uid,
        password: hashed,
        createdAt: now,
        updatedAt: now,
      });
    });

    adminCheckedKey = cacheKey;
  } catch (err) {
    console.error("[ENV_BOOTSTRAP_ADMIN_ERROR]", err);
  }
}
