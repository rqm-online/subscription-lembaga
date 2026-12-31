export const dynamic = "force-dynamic";
import { redirect } from "next/navigation";
import { getOrtuSession } from "../../actions";
import { getProgramDonasiAktif } from "./actions";
import DonasiOrtuClient from "./DonasiOrtuClient";
import { PublicTenantUnavailable } from "@/components/PublicTenantUnavailable";
import { isFeatureLocked } from "@/lib/features";
import { getTenantLockedFeaturesById } from "@/lib/tenant";
import { getTenantBasePathFromHeaders } from "@/lib/tenant-context";

export default async function DonasiPage() {
  const basePath = await getTenantBasePathFromHeaders();
  const profil = await getOrtuSession();
  if (!profil) {
    redirect(`${basePath}/portal-ortu/login`);
  }

  const lockedFeatures = await getTenantLockedFeaturesById(profil.idCabang);
  if (isFeatureLocked(lockedFeatures, "keuangan.wakaf")) {
    return (
      <PublicTenantUnavailable
        title="Fitur Wakaf Tidak Tersedia"
        message="Modul donasi dan wakaf tidak diaktifkan pada paket layanan lembaga Anda."
        backHref={`${basePath}/portal-ortu`}
        backLabel="Kembali ke Beranda Portal"
      />
    );
  }

  const res = await getProgramDonasiAktif();
  const programs = res.success ? res.data : [];

  return <DonasiOrtuClient initialPrograms={programs || []} />;
}


