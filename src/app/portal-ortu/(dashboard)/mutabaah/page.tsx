import { redirect } from "next/navigation";
import { getMutabaahOrtuData, getOrtuSession } from "../../actions";
import { MutabaahOrtuClient } from "./MutabaahOrtuClient";
import { getTenantBasePathFromHeaders } from "@/lib/tenant-context";
import { PublicTenantUnavailable } from "@/components/PublicTenantUnavailable";
import { isFeatureLocked } from "@/lib/features";
import { getTenantLockedFeaturesById } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export default async function MutabaahOrtuPage() {
  const basePath = await getTenantBasePathFromHeaders();
  const session = await getOrtuSession();
  if (!session) {
    redirect(`${basePath}/portal-ortu/login`);
  }

  const lockedFeatures = await getTenantLockedFeaturesById(session.idCabang);
  if (isFeatureLocked(lockedFeatures, "mutabaah.riwayat")) {
    return (
      <PublicTenantUnavailable
        title="Fitur Mutaba'ah Tidak Tersedia"
        message="Modul mutaba'ah tidak diaktifkan pada paket layanan lembaga Anda."
        backHref={`${basePath}/portal-ortu`}
        backLabel="Kembali ke Beranda Portal"
      />
    );
  }

  const data = await getMutabaahOrtuData();

  if (!data || !data.profil) {
    redirect(`${basePath}/portal-ortu/login`);
  }

  return (
    <MutabaahOrtuClient 
      profil={data.profil} 
      riwayat={data.riwayat}
      isInputMandiriAktif={data.isInputMandiriAktif}
      alasanLiburMandiri={data.alasanLiburMandiri}
    />
  );
}
