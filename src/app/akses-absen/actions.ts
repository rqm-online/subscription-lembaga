"use server";

import { db } from "@/db";
import { pengaturanProfil } from "@/db/schema";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { signToken } from "@/lib/jwt";
import { KIOSK_COOKIE_NAME, timingSafeEqualStrings } from "@/lib/auth-guard";
import {
  checkRateLimit,
  getRequestIp,
  recordFailure,
  resetRateLimit,
} from "@/lib/rate-limit";
import { getTenantBySlug } from "@/lib/tenant";
import { checkPublicTenantAvailability, getRequestTenantSlug } from "@/lib/tenant-context";
import { getFirstUnlockedKioskPath } from "@/lib/features";

const KIOSK_MAX_ATTEMPTS = 5;
const KIOSK_WINDOW_MS = 15 * 60 * 1000;

export async function verifyPasswordAbsen(password: string, tenantSlug?: string | null) {
  const slug = (tenantSlug || (await getRequestTenantSlug()))?.trim().toLowerCase();
  if (!slug) {
    return { success: false, message: "Lembaga tidak ditemukan. Buka melalui tautan Kiosk resmi lembaga." };
  }

  const tenant = await getTenantBySlug(slug);
  if (!tenant) {
    return { success: false, message: "Lembaga tidak ditemukan." };
  }

  const availability = checkPublicTenantAvailability(tenant);
  if (!availability.allowed) {
    return { success: false, message: availability.message };
  }

  const firstUnlockedPath = getFirstUnlockedKioskPath(tenant.fiturTerkunci);
  if (!firstUnlockedPath) {
    return {
      success: false,
      message: "Semua fitur mesin absensi Kiosk dikunci pada paket layanan lembaga Anda.",
    };
  }

  const ip = await getRequestIp();
  const rateKey = `kiosk_login:${tenant.id}:${ip}`;
  const rateCheck = checkRateLimit(rateKey, KIOSK_MAX_ATTEMPTS, KIOSK_WINDOW_MS);
  if (!rateCheck.allowed) {
    return {
      success: false,
      message: `Terlalu banyak percobaan gagal. Silakan coba lagi dalam ${Math.ceil(rateCheck.retryAfterSeconds / 60)} menit.`,
    };
  }

  const [profil] = await db
    .select()
    .from(pengaturanProfil)
    .where(eq(pengaturanProfil.idCabang, tenant.id))
    .limit(1);

  if (!profil || !profil.passwordAbsensi) {
    return { success: false, message: "Password akses absensi belum diatur oleh Admin. Silakan hubungi Admin." };
  }

  if (password && timingSafeEqualStrings(password, profil.passwordAbsensi)) {
    resetRateLimit(rateKey);
    const token = await signToken({ type: "kiosk_access", idCabang: tenant.id }, "24h");
    const cookieStore = await cookies();
    cookieStore.set(KIOSK_COOKIE_NAME, token, {
      path: "/",
      maxAge: 60 * 60 * 24, // 24 hours
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    return { success: true, redirectPath: firstUnlockedPath };
  }

  recordFailure(rateKey, KIOSK_WINDOW_MS);
  return { success: false, message: "Password salah!" };
}
