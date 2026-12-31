"use server";

import { db } from "@/db";
import { santriPrivat } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { setSantriPrivatSession, clearSantriPrivatSession } from "@/lib/session-privat";
import { redirect } from "next/navigation";
import { timingSafeEqualStrings } from "@/lib/auth-guard";
import {
  checkRateLimit,
  getRequestIp,
  recordFailure,
  resetRateLimit,
} from "@/lib/rate-limit";
import { getTenantBySlug } from "@/lib/tenant";
import {
  checkPublicTenantAvailability,
  getRequestTenantSlug,
  getTenantBasePathFromHeaders,
} from "@/lib/tenant-context";

const PRIVAT_MAX_ATTEMPTS = 5;
const PRIVAT_WINDOW_MS = 15 * 60 * 1000;

export async function loginPrivat(formData: FormData) {
  const kontak = (formData.get("kontak") as string)?.trim() || "";
  const password = (formData.get("password") as string) || "";
  const explicitSlug = (formData.get("tenantSlug") as string)?.trim() || null;

  if (!kontak) return { success: false, error: "Kontak / No. WA wajib diisi" };

  const slug = (explicitSlug || (await getRequestTenantSlug()))?.trim().toLowerCase();
  if (!slug) {
    return { success: false, error: "Lembaga tidak ditemukan. Gunakan link portal resmi lembaga." };
  }
  const tenant = await getTenantBySlug(slug);
  if (!tenant) {
    return { success: false, error: "Lembaga tidak ditemukan." };
  }
  const availability = checkPublicTenantAvailability(tenant, "portal.privat");
  if (!availability.allowed) {
    return { success: false, error: availability.message };
  }

  const ip = await getRequestIp();
  const rateKey = `privat_login:${tenant.id}:${ip}:${kontak}`;
  const rateCheck = checkRateLimit(rateKey, PRIVAT_MAX_ATTEMPTS, PRIVAT_WINDOW_MS);
  if (!rateCheck.allowed) {
    return {
      success: false,
      error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(rateCheck.retryAfterSeconds / 60)} menit.`,
    };
  }

  const [user] = await db
    .select()
    .from(santriPrivat)
    .where(and(eq(santriPrivat.kontakOrtu, kontak), eq(santriPrivat.idCabang, tenant.id)));

  if (!user) {
    recordFailure(rateKey, PRIVAT_WINDOW_MS);
    return { success: false, error: "Data santri tidak ditemukan di lembaga ini." };
  }

  if (user.statusSantri !== "aktif") {
    return { success: false, error: "Status santri tidak aktif." };
  }

  if (user.password && user.password !== "") {
    if (!timingSafeEqualStrings(password, user.password)) {
      recordFailure(rateKey, PRIVAT_WINDOW_MS);
      return { success: false, error: "Password salah." };
    }
  } else {
    if (password) {
      return { success: false, error: "Akun ini belum di-set password oleh Admin. Kosongkan kolom password." };
    }
  }

  resetRateLimit(rateKey);
  await setSantriPrivatSession(user.id, tenant.id);
  return { success: true };
}

export async function logoutPrivat() {
  const basePath = await getTenantBasePathFromHeaders();
  await clearSantriPrivatSession();
  redirect(`${basePath}/portal-privat/login`);
}
