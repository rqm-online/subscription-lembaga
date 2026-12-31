import { checkPublicTenantAvailability, resolvePublicTenant } from "@/lib/tenant-context";
import { PublicTenantUnavailable } from "@/components/PublicTenantUnavailable";
import { AksesAbsenClient } from "./AksesAbsenClient";
import { getFirstUnlockedKioskPath } from "@/lib/features";

export const dynamic = "force-dynamic";

export default async function AksesAbsenPage() {
  const resolved = await resolvePublicTenant();
  if (!resolved) {
    return (
      <PublicTenantUnavailable
        title="Akses Mesin Kiosk"
        message="Silakan buka mesin Kiosk melalui tautan resmi lembaga Anda (contoh: /l/kode-lembaga/akses-absen)."
      />
    );
  }

  const availability = checkPublicTenantAvailability(resolved.tenant);
  if (!availability.allowed) {
    return (
      <PublicTenantUnavailable
        title={availability.title}
        message={availability.message}
        backHref={resolved.basePath}
      />
    );
  }

  const defaultKioskPath = getFirstUnlockedKioskPath(resolved.tenant.fiturTerkunci);
  if (!defaultKioskPath) {
    return (
      <PublicTenantUnavailable
        title="Mesin Kiosk Tidak Tersedia"
        message="Semua fitur mesin absensi Kiosk (Pindai QR, Manual, Wajah) dikunci pada paket layanan lembaga Anda."
        backHref={resolved.basePath}
      />
    );
  }

  return (
    <AksesAbsenClient
      tenantSlug={resolved.tenant.slug || undefined}
      namaLembaga={resolved.tenant.namaCabang}
      defaultKioskPath={defaultKioskPath}
    />
  );
}
