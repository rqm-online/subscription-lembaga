import { redirect } from "next/navigation";
import { getOrtuSession } from "../actions";
import { LoginOrtuClient } from "./LoginOrtuClient";
import { checkPublicTenantAvailability, resolvePublicTenant } from "@/lib/tenant-context";
import { PublicTenantUnavailable } from "@/components/PublicTenantUnavailable";

export const dynamic = "force-dynamic";

export default async function OrtuLoginPage() {
  const resolved = await resolvePublicTenant();
  if (!resolved) {
    return (
      <PublicTenantUnavailable
        title="Portal Wali Santri"
        message="Silakan masuk menggunakan tautan resmi Portal Orang Tua dari lembaga Anda (contoh: /l/kode-lembaga/portal-ortu)."
      />
    );
  }

  const availability = checkPublicTenantAvailability(resolved.tenant, "portal.ortu");
  if (!availability.allowed) {
    return (
      <PublicTenantUnavailable
        title={availability.title}
        message={availability.message}
        backHref={resolved.basePath}
      />
    );
  }

  const profil = await getOrtuSession();
  if (profil && profil.idCabang === resolved.tenant.id) {
    redirect(`${resolved.basePath}/portal-ortu`);
  }

  return (
    <LoginOrtuClient
      tenantSlug={resolved.tenant.slug || undefined}
      namaLembaga={resolved.tenant.namaCabang}
    />
  );
}
