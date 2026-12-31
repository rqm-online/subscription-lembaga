import { redirect } from "next/navigation";
import { getGuruDashboardData, getGuruSession } from "../actions";
import { MutabaahGuruClient } from "./MutabaahGuruClient";
import { getSantriHalaqohGuru, getRiwayatMutabaahGuru } from "./actions";
import { getTenantBasePathFromHeaders } from "@/lib/tenant-context";
import { PublicTenantUnavailable } from "@/components/PublicTenantUnavailable";
import { isFeatureLocked } from "@/lib/features";
import { getTenantLockedFeaturesById } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export default async function MutabaahGuruPage() {
  const basePath = await getTenantBasePathFromHeaders();
  const guruSession = await getGuruSession();
  if (!guruSession) {
    redirect(`${basePath}/portal-guru/login`);
  }

  const lockedFeatures = await getTenantLockedFeaturesById(guruSession.idCabang);
  if (isFeatureLocked(lockedFeatures, "mutabaah.riwayat")) {
    return (
      <PublicTenantUnavailable
        title="Fitur Mutaba'ah Tidak Tersedia"
        message="Modul mutaba'ah santri tidak diaktifkan pada paket layanan lembaga Anda."
        backHref={`${basePath}/portal-guru`}
        backLabel="Kembali ke Portal Guru"
      />
    );
  }

  const [guruData, listSantri, riwayatData] = await Promise.all([
    getGuruDashboardData(),
    getSantriHalaqohGuru(),
    getRiwayatMutabaahGuru()
  ]);

  if (!guruData) {
    redirect(`${basePath}/portal-guru/login`);
  }

  return (
    <MutabaahGuruClient 
      profil={guruData.profil} 
      listSantri={listSantri.data || []} 
      riwayat={riwayatData.data || []} 
    />
  );
}
