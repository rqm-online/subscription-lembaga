import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { pengaturanHalamanSukses, pengaturanProfil } from "@/db/schema";
import { getAdminSession, isHeadAdmin } from "@/lib/auth-guard";
import { ensureAdminPengurusFromEnv } from "@/lib/env-bootstrap";
import { checkPublicTenantAvailability, resolvePublicTenant } from "@/lib/tenant-context";
import { PublicTenantUnavailable } from "@/components/PublicTenantUnavailable";
import LoginClient from "./LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  await ensureAdminPengurusFromEnv();
  const resolved = await resolvePublicTenant();

  if (resolved) {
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
  }

  const session = await getAdminSession();
  if (session && !isHeadAdmin(session)) {
    if (!resolved || session.user.idCabang === resolved.tenant.id) {
      redirect("/dashboard");
    }
  }

  if (!resolved) {
    return <LoginClient initialLogoUrl={null} namaLembaga={null} />;
  }

  const [[profil], [halamanSukses]] = await Promise.all([
    db
      .select({
        namaRumahQuran: pengaturanProfil.namaRumahQuran,
        urlLogo: pengaturanProfil.urlLogo,
      })
      .from(pengaturanProfil)
      .where(eq(pengaturanProfil.idCabang, resolved.tenant.id))
      .limit(1),
    db
      .select({ urlLogo: pengaturanHalamanSukses.urlLogo })
      .from(pengaturanHalamanSukses)
      .where(eq(pengaturanHalamanSukses.idCabang, resolved.tenant.id))
      .limit(1),
  ]);

  return (
    <LoginClient
      tenantSlug={resolved.tenant.slug || undefined}
      namaLembaga={profil?.namaRumahQuran || resolved.tenant.namaCabang}
      initialLogoUrl={profil?.urlLogo || halamanSukses?.urlLogo || null}
    />
  );
}
