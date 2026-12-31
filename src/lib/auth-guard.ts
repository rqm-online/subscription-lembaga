import { createHash, timingSafeEqual } from "crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { verifyToken } from "@/lib/jwt";
import { isFeatureLocked, type FeatureKey } from "@/lib/features";
import { evaluateTenantLicense, getTenantById, type TenantRecord } from "@/lib/tenant";

export const KIOSK_COOKIE_NAME = "rq_absen_access";

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
  idCabang: string | null;
}

export interface AdminSession {
  user: AdminUser;
  session: {
    id: string;
    userId: string;
  };
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a).digest();
  const hashB = createHash("sha256").update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

export function verifyAdminDeletePassword(password: string | undefined | null): boolean {
  const expected = process.env.ADMIN_DELETE_PASSWORD;
  if (!expected || !expected.trim() || !password) {
    return false;
  }
  return timingSafeEqualStrings(
    password.trim().toLowerCase(),
    expected.trim().toLowerCase()
  );
}

export async function getAdminSession(): Promise<AdminSession | null> {
  try {
    const hdrs = await headers();
    const res = await auth.api.getSession({ headers: hdrs });
    if (!res || !res.user || !res.session) {
      return null;
    }

    const rawUser = res.user as {
      id: string;
      email: string;
      name: string;
      role?: string | null;
      idCabang?: string | null;
    };

    return {
      user: {
        id: rawUser.id,
        email: rawUser.email,
        name: rawUser.name,
        role: rawUser.role || "admin_cabang",
        idCabang: rawUser.idCabang ?? null,
      },
      session: {
        id: res.session.id,
        userId: res.session.userId,
      },
    };
  } catch {
    return null;
  }
}

export function isHeadAdmin(session: AdminSession): boolean {
  return session.user.role === "superadmin";
}

export function enforceCabangFilter(
  session: AdminSession,
  requestedCabang?: string | null
): string | null {
  if (isHeadAdmin(session)) {
    return requestedCabang || null;
  }
  return session.user.idCabang || "__unassigned__";
}

export async function validateTenantAccess(
  session: AdminSession,
  feature?: FeatureKey
): Promise<{ ok: true; tenant: TenantRecord | null } | { ok: false; reason: "unassigned" | "inactive" | "expired" | "locked" }> {
  if (isHeadAdmin(session)) {
    return { ok: true, tenant: null };
  }
  if (!session.user.idCabang) {
    return { ok: false, reason: "unassigned" };
  }
  const tenant = await getTenantById(session.user.idCabang);
  const license = evaluateTenantLicense(tenant);
  if (!license.valid) {
    return {
      ok: false,
      reason: license.reason === "inactive" ? "inactive" : license.reason === "missing" ? "unassigned" : "expired",
    };
  }
  if (feature && isFeatureLocked(tenant?.fiturTerkunci, feature)) {
    return { ok: false, reason: "locked" };
  }
  return { ok: true, tenant };
}

export async function requireAdminPage(options?: {
  headAdminOnly?: boolean;
  feature?: FeatureKey;
}): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) {
    redirect("/login");
  }
  if (options?.headAdminOnly && !isHeadAdmin(session)) {
    redirect("/dashboard");
  }
  const access = await validateTenantAccess(session, options?.feature);
  if (!access.ok) {
    if (access.reason === "locked") {
      redirect(`/fitur-terkunci?feature=${encodeURIComponent(options?.feature || "")}`);
    }
    redirect(`/langganan-berakhir?reason=${encodeURIComponent(access.reason)}`);
  }
  return session;
}

export async function requireAdminAction(options?: {
  headAdminOnly?: boolean;
  feature?: FeatureKey;
}): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) {
    throw new Error("Akses ditolak: Silakan login sebagai Admin.");
  }
  if (options?.headAdminOnly && !isHeadAdmin(session)) {
    throw new Error("Akses ditolak: Memerlukan hak akses Superadmin.");
  }
  const access = await validateTenantAccess(session, options?.feature);
  if (!access.ok) {
    if (access.reason === "locked") {
      throw new Error("Fitur ini dikunci pada paket lembaga Anda. Hubungi penyedia layanan.");
    }
    if (access.reason === "expired") {
      throw new Error("Masa berlangganan lembaga Anda telah berakhir.");
    }
    throw new Error("Akun lembaga Anda tidak aktif atau belum terhubung ke lembaga.");
  }
  return session;
}

export async function getKioskSessionInfo(): Promise<{
  valid: boolean;
  idCabang: string | null;
}> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(KIOSK_COOKIE_NAME)?.value;
    if (!token) return { valid: false, idCabang: null };
    const payload = await verifyToken(token);
    if (!payload || payload.type !== "kiosk_access") {
      return { valid: false, idCabang: null };
    }
    return {
      valid: true,
      idCabang: typeof payload.idCabang === "string" ? payload.idCabang : null,
    };
  } catch {
    return { valid: false, idCabang: null };
  }
}

export async function getKioskSession(): Promise<boolean> {
  const info = await getKioskSessionInfo();
  return info.valid;
}

export async function getKioskOrAdminSession(): Promise<{
  authorized: boolean;
  adminSession: AdminSession | null;
  kioskIdCabang: string | null;
}> {
  const adminSession = await getAdminSession();
  if (adminSession) {
    return {
      authorized: true,
      adminSession,
      kioskIdCabang: isHeadAdmin(adminSession) ? null : adminSession.user.idCabang,
    };
  }
  const kioskInfo = await getKioskSessionInfo();
  return {
    authorized: kioskInfo.valid,
    adminSession: null,
    kioskIdCabang: kioskInfo.idCabang,
  };
}

export async function requireKioskOrAdminPage(options?: {
  feature?: FeatureKey;
}): Promise<{
  adminSession: AdminSession | null;
  kioskIdCabang: string | null;
}> {
  const { authorized, adminSession, kioskIdCabang } = await getKioskOrAdminSession();
  const { getRequestTenantSlug } = await import("@/lib/tenant-context");
  const { getTenantBySlug } = await import("@/lib/tenant");
  const requestSlug = await getRequestTenantSlug();
  const aksesAbsenTarget = requestSlug ? `/l/${requestSlug}/akses-absen` : "/akses-absen";

  if (!authorized) {
    redirect(aksesAbsenTarget);
  }
  if (adminSession) {
    const access = await validateTenantAccess(adminSession, options?.feature);
    if (!access.ok) {
      if (access.reason === "locked") {
        redirect(`/fitur-terkunci?feature=${encodeURIComponent(options?.feature || "")}`);
      }
      redirect(`/langganan-berakhir?reason=${encodeURIComponent(access.reason)}`);
    }
  } else {
    let targetTenant = kioskIdCabang ? await getTenantById(kioskIdCabang) : null;
    if (requestSlug) {
      const slugTenant = await getTenantBySlug(requestSlug);
      if (!slugTenant || (kioskIdCabang && slugTenant.id !== kioskIdCabang)) {
        redirect(aksesAbsenTarget);
      }
      targetTenant = slugTenant;
    }
    if (targetTenant) {
      const lic = evaluateTenantLicense(targetTenant);
      if (!lic.valid) {
        redirect(aksesAbsenTarget);
      }
      if (options?.feature && isFeatureLocked(targetTenant.fiturTerkunci, options.feature)) {
        redirect(aksesAbsenTarget);
      }
    }
  }
  return { adminSession, kioskIdCabang };
}

export async function requireKioskOrAdminAction(): Promise<{
  adminSession: AdminSession | null;
  kioskIdCabang: string | null;
}> {
  const { authorized, adminSession, kioskIdCabang } = await getKioskOrAdminSession();
  if (!authorized) {
    throw new Error("Akses Kiosk ditolak. Silakan masukkan password akses absensi.");
  }
  return { adminSession, kioskIdCabang };
}

export function verifyCronSecret(request: Request): NextResponse | null {
  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret || !expectedSecret.trim()) {
    return NextResponse.json(
      { error: "Server CRON_SECRET is not configured" },
      { status: 500 }
    );
  }
  const authHeader = request.headers.get("authorization") || "";
  const expectedHeader = `Bearer ${expectedSecret}`;
  if (!timingSafeEqualStrings(authHeader, expectedHeader)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
