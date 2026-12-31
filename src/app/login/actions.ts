"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getAdminSession, isHeadAdmin, validateTenantAccess } from "@/lib/auth-guard";
import { getTenantBySlug } from "@/lib/tenant";
import { getRequestTenantSlug } from "@/lib/tenant-context";

export async function verifyPublicAdminLogin(explicitTenantSlug?: string | null): Promise<{
  allowed: boolean;
  error?: string;
}> {
  const session = await getAdminSession();
  if (!session) {
    return { allowed: false, error: "Sesi gagal dibuat. Silakan coba lagi." };
  }

  if (isHeadAdmin(session)) {
    await auth.api.signOut({ headers: await headers() });
    return {
      allowed: false,
      error: "Akun ini tidak dapat masuk melalui halaman login lembaga.",
    };
  }

  const access = await validateTenantAccess(session);
  if (!access.ok && access.reason === "unassigned") {
    await auth.api.signOut({ headers: await headers() });
    return {
      allowed: false,
      error: "Akun Anda belum terhubung ke lembaga aktif. Hubungi penyedia layanan.",
    };
  }

  const slug = (explicitTenantSlug || (await getRequestTenantSlug()))?.trim().toLowerCase();
  if (slug) {
    const targetTenant = await getTenantBySlug(slug);
    if (!targetTenant) {
      await auth.api.signOut({ headers: await headers() });
      return {
        allowed: false,
        error: "Lembaga pada tautan login ini tidak ditemukan.",
      };
    }
    if (session.user.idCabang !== targetTenant.id) {
      await auth.api.signOut({ headers: await headers() });
      return {
        allowed: false,
        error: `Akun pengurus ini tidak terdaftar di ${targetTenant.namaCabang}. Gunakan tautan login lembaga Anda sendiri.`,
      };
    }
  }

  return { allowed: true };
}
