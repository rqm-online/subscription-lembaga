import { redirect } from "next/navigation";
import { getGuruSession } from "../actions";
import LoginGuruClient from "./LoginGuruClient";
import { checkPublicTenantAvailability, resolvePublicTenant } from "@/lib/tenant-context";
import { PublicTenantUnavailable } from "@/components/PublicTenantUnavailable";

export const dynamic = "force-dynamic";

export default async function GuruLoginPage() {
  const resolved = await resolvePublicTenant();
  if (!resolved) {
    return (
      <PublicTenantUnavailable
        title="Portal HRIS Guru"
        message="Silakan masuk menggunakan tautan resmi Portal Guru dari lembaga Anda (contoh: /l/kode-lembaga/portal-guru)."
      />
    );
  }

  const availability = checkPublicTenantAvailability(resolved.tenant, "portal.guru");
  if (!availability.allowed) {
    return (
      <PublicTenantUnavailable
        title={availability.title}
        message={availability.message}
        backHref={resolved.basePath}
      />
    );
  }

  const session = await getGuruSession();
  if (session && session.idCabang === resolved.tenant.id) {
    redirect(`${resolved.basePath}/portal-guru`);
  }

  return (
    <LoginGuruClient
      tenantSlug={resolved.tenant.slug || undefined}
      namaLembaga={resolved.tenant.namaCabang}
    />
  );
}
