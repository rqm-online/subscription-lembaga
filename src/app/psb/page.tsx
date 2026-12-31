import { eq } from "drizzle-orm";
import { db } from "@/db";
import { pengaturanProfil } from "@/db/schema";
import { checkPublicTenantAvailability, resolvePublicTenant } from "@/lib/tenant-context";
import { PublicTenantUnavailable } from "@/components/PublicTenantUnavailable";
import { PsbFormClient } from "./PsbFormClient";

export const dynamic = "force-dynamic";

export default async function PSBPage() {
  const resolved = await resolvePublicTenant();
  if (!resolved) {
    return (
      <PublicTenantUnavailable
        title="Tautan Pendaftaran Lembaga"
        message="Silakan buka formulir pendaftaran melalui tautan resmi lembaga Anda (contoh: /l/kode-lembaga/psb)."
      />
    );
  }

  const availability = checkPublicTenantAvailability(resolved.tenant, "db.psb");
  if (!availability.allowed) {
    return (
      <PublicTenantUnavailable
        title={availability.title}
        message={availability.message}
        backHref={resolved.basePath}
      />
    );
  }

  const [profil] = await db
    .select()
    .from(pengaturanProfil)
    .where(eq(pengaturanProfil.idCabang, resolved.tenant.id))
    .limit(1);

  if (profil) {
    if (profil.isPsbAktif === false) {
      return (
        <PublicTenantUnavailable
          title="Pendaftaran Ditutup"
          message={`Mohon maaf, pendaftaran santri baru di ${profil.namaRumahQuran || resolved.tenant.namaCabang} saat ini sedang ditutup.`}
          backHref={resolved.basePath}
        />
      );
    }
    if (profil.isCountdownAktif && profil.batasWaktuPsb && new Date() > new Date(profil.batasWaktuPsb)) {
      return (
        <PublicTenantUnavailable
          title="Batas Waktu Berakhir"
          message={`Mohon maaf, batas waktu pendaftaran santri baru di ${profil.namaRumahQuran || resolved.tenant.namaCabang} telah berakhir.`}
          backHref={resolved.basePath}
        />
      );
    }
  }

  return (
    <PsbFormClient
      tenantSlug={resolved.tenant.slug || ""}
      namaLembaga={profil?.namaRumahQuran || resolved.tenant.namaCabang}
    />
  );
}
