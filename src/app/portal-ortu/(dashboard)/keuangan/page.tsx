export const dynamic = "force-dynamic";
import { redirect } from "next/navigation";
import { getOrtuSession } from "../../actions";
import { getKeuanganData } from "./actions";
import { KeuanganOrtuClient } from "./KeuanganClient";
import { PublicTenantUnavailable } from "@/components/PublicTenantUnavailable";
import { areAllFeaturesLocked, PORTAL_ORTU_KEUANGAN_FEATURES } from "@/lib/features";
import { getTenantLockedFeaturesById } from "@/lib/tenant";
import { getTenantBasePathFromHeaders } from "@/lib/tenant-context";

export default async function KeuanganOrtuPage() {
  const basePath = await getTenantBasePathFromHeaders();
  const profil = await getOrtuSession();
  if (!profil) {
    redirect(`${basePath}/portal-ortu/login`);
  }

  const lockedFeatures = await getTenantLockedFeaturesById(profil.idCabang);
  if (areAllFeaturesLocked(lockedFeatures, PORTAL_ORTU_KEUANGAN_FEATURES)) {
    return (
      <PublicTenantUnavailable
        title="Fitur Keuangan Tidak Tersedia"
        message="Modul keuangan tidak diaktifkan pada paket layanan lembaga Anda."
        backHref={`${basePath}/portal-ortu`}
        backLabel="Kembali ke Beranda Portal"
      />
    );
  }

  const data = await getKeuanganData();

  return <KeuanganOrtuClient data={data} />;
}

