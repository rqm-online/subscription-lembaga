import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { isFeatureLocked, type FeatureKey } from "@/lib/features";
import { evaluateTenantLicense, getTenantBySlug, type TenantRecord } from "@/lib/tenant";

export const TENANT_SLUG_HEADER = "x-tenant-slug";

export async function getRequestTenantSlug(): Promise<string | null> {
  const hdrs = await headers();
  const raw = hdrs.get(TENANT_SLUG_HEADER);
  if (!raw || !raw.trim()) return null;
  return raw.trim().toLowerCase();
}

export async function getTenantBasePathFromHeaders(): Promise<string> {
  const slug = await getRequestTenantSlug();
  return slug ? `/l/${slug}` : "";
}

export async function resolvePublicTenant(explicitSlug?: string | null): Promise<{
  tenant: TenantRecord;
  basePath: string;
} | null> {
  const slug = (explicitSlug || (await getRequestTenantSlug()))?.trim().toLowerCase();
  if (!slug) return null;

  const tenant = await getTenantBySlug(slug);
  if (!tenant) {
    notFound();
  }
  return {
    tenant,
    basePath: `/l/${tenant.slug || slug}`,
  };
}

export function checkPublicTenantAvailability(
  tenant: TenantRecord,
  requiredFeature?: FeatureKey
): { allowed: true } | { allowed: false; title: string; message: string } {
  const license = evaluateTenantLicense(tenant);
  if (!license.valid) {
    return {
      allowed: false,
      title: license.reason === "inactive" ? "Layanan Lembaga Nonaktif" : "Masa Layanan Berakhir",
      message:
        license.reason === "inactive"
          ? `Layanan untuk ${tenant.namaCabang} saat ini sedang dinonaktifkan sementara.`
          : `Masa aktif layanan untuk ${tenant.namaCabang} telah berakhir. Silakan hubungi pengurus lembaga.`,
    };
  }
  if (requiredFeature && isFeatureLocked(tenant.fiturTerkunci, requiredFeature)) {
    return {
      allowed: false,
      title: "Fitur Tidak Tersedia",
      message: `Fitur ini belum diaktifkan pada paket layanan ${tenant.namaCabang}.`,
    };
  }
  return { allowed: true };
}
