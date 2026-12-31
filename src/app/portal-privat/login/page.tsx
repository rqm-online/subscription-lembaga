import { redirect } from "next/navigation";
import { getSantriPrivatSession } from "@/lib/session-privat";
import LoginPrivatClient from "./LoginPrivatClient";
import { checkPublicTenantAvailability, resolvePublicTenant } from "@/lib/tenant-context";
import { PublicTenantUnavailable } from "@/components/PublicTenantUnavailable";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Login Portal Privat | Sistem Absensi",
  description: "Login untuk Santri Privat",
};

export default async function LoginPrivatPage() {
  const resolved = await resolvePublicTenant();
  if (!resolved) {
    return (
      <PublicTenantUnavailable
        title="Portal Santri Privat"
        message="Silakan masuk menggunakan tautan resmi Portal Privat dari lembaga Anda (contoh: /l/kode-lembaga/portal-privat)."
      />
    );
  }

  const availability = checkPublicTenantAvailability(resolved.tenant, "portal.privat");
  if (!availability.allowed) {
    return (
      <PublicTenantUnavailable
        title={availability.title}
        message={availability.message}
        backHref={resolved.basePath}
      />
    );
  }

  const session = await getSantriPrivatSession();
  if (session && session.idCabang === resolved.tenant.id) {
    redirect(`${resolved.basePath}/portal-privat`);
  }

  return (
    <LoginPrivatClient
      tenantSlug={resolved.tenant.slug || undefined}
      namaLembaga={resolved.tenant.namaCabang}
    />
  );
}
