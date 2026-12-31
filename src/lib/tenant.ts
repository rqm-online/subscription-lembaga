import { db } from "@/db";
import { cabang } from "@/db/schema";
import { eq } from "drizzle-orm";
import { parseLockedFeatures, type FeatureKey } from "@/lib/features";

export type TenantRecord = typeof cabang.$inferSelect;

export interface TenantLicenseStatus {
  valid: boolean;
  reason?: "inactive" | "expired" | "missing";
  daysRemaining?: number | null;
}

export function evaluateTenantLicense(
  tenant: TenantRecord | null | undefined,
  now: Date = new Date()
): TenantLicenseStatus {
  if (!tenant) {
    return { valid: false, reason: "missing" };
  }
  if (!tenant.isAktif) {
    return { valid: false, reason: "inactive" };
  }
  if (tenant.tipeLisensi === "lifetime") {
    return { valid: true, daysRemaining: null };
  }

  // Subscription mode
  if (!tenant.tanggalBerakhirLangganan) {
    return { valid: false, reason: "expired", daysRemaining: 0 };
  }
  const endMs = new Date(tenant.tanggalBerakhirLangganan).getTime();
  const nowMs = now.getTime();
  if (Number.isNaN(endMs) || nowMs > endMs) {
    return { valid: false, reason: "expired", daysRemaining: 0 };
  }
  const daysRemaining = Math.max(0, Math.ceil((endMs - nowMs) / (1000 * 60 * 60 * 24)));
  return { valid: true, daysRemaining };
}

export async function getTenantById(idCabang: string): Promise<TenantRecord | null> {
  if (!idCabang) return null;
  const [row] = await db.select().from(cabang).where(eq(cabang.id, idCabang)).limit(1);
  return row ?? null;
}

export async function getTenantBySlug(slug: string): Promise<TenantRecord | null> {
  const clean = slug?.trim().toLowerCase();
  if (!clean) return null;
  const [row] = await db.select().from(cabang).where(eq(cabang.slug, clean)).limit(1);
  return row ?? null;
}

export async function getActiveLicensedTenants(now: Date = new Date()): Promise<TenantRecord[]> {
  const rows = await db.select().from(cabang).where(eq(cabang.isAktif, true));
  return rows.filter((t) => evaluateTenantLicense(t, now).valid);
}

export function getTenantLockedFeatures(tenant: TenantRecord | null | undefined): FeatureKey[] {
  if (!tenant) return [];
  return parseLockedFeatures(tenant.fiturTerkunci);
}

export async function getTenantLockedFeaturesById(
  idCabang: string | null | undefined
): Promise<FeatureKey[]> {
  if (!idCabang) return [];
  const tenant = await getTenantById(idCabang);
  return getTenantLockedFeatures(tenant);
}

export function slugifyLembagaName(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "lembaga"
  );
}
