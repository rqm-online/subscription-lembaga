export const dynamic = "force-dynamic";
import { getKatalogOrtu, getRiwayatPesananOrtu } from "./actions";
import KebutuhanOrtuClient from "./KebutuhanOrtuClient";
import { getOrtuSession } from "../../actions";
import { redirect } from "next/navigation";
import { getTenantBasePathFromHeaders } from "@/lib/tenant-context";
import { PublicTenantUnavailable } from "@/components/PublicTenantUnavailable";
import { isFeatureLocked } from "@/lib/features";
import { getTenantLockedFeaturesById } from "@/lib/tenant";

export const metadata = {
  title: "Kebutuhan Santri | Portal Wali Santri",
};

export default async function KebutuhanOrtuPage() {
  const basePath = await getTenantBasePathFromHeaders();
  const profil = await getOrtuSession();
  if (!profil) {
    redirect(`${basePath}/portal-ortu/login`);
  }

  const lockedFeatures = await getTenantLockedFeaturesById(profil.idCabang);
  if (isFeatureLocked(lockedFeatures, "keuangan.katalog")) {
    return (
      <PublicTenantUnavailable
        title="Fitur Kebutuhan Tidak Tersedia"
        message="Modul katalog kebutuhan santri tidak diaktifkan pada paket layanan lembaga Anda."
        backHref={`${basePath}/portal-ortu`}
        backLabel="Kembali ke Beranda Portal"
      />
    );
  }
  const santriId = profil.id;

  // Ambil saldo tabungan langsung dari tabel santri
  let totalSaldo = profil.saldoTabungan || 0;

  const [katalogRes, riwayatRes] = await Promise.all([
    getKatalogOrtu(),
    getRiwayatPesananOrtu()
  ]);

  const katalog = katalogRes.success && Array.isArray(katalogRes.data) ? katalogRes.data : [];
  const riwayat = riwayatRes.success && Array.isArray(riwayatRes.data) ? riwayatRes.data : [];

  return <KebutuhanOrtuClient katalog={katalog} riwayatPesanan={riwayat} saldo={totalSaldo} />;
}

