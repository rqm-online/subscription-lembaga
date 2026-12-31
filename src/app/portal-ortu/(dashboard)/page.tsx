import { getOrtuSession } from "../actions";
import { getKeuanganData } from "./keuangan/actions";
import { db } from "@/db";
import { pengumumanPortal, notifikasiPortal } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { DashboardOrtuClient } from "./DashboardOrtuClient";
import { areAllFeaturesLocked, PORTAL_ORTU_KEUANGAN_FEATURES } from "@/lib/features";
import { getTenantLockedFeaturesById } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export default async function PortalOrtuDashboard() {
  const profil = await getOrtuSession();
  
  if (!profil) {
    return null;
  }

  const lockedFeatures = await getTenantLockedFeaturesById(profil.idCabang);
  const isKeuanganLocked = areAllFeaturesLocked(lockedFeatures, PORTAL_ORTU_KEUANGAN_FEATURES);

  // Fetch financial data for the dashboard cards only when unlocked
  const keuangan = isKeuanganLocked ? null : await getKeuanganData();

  // Fetch active announcements (scoped per lembaga)
  const { and } = await import("drizzle-orm");
  const allPengumuman = await db.select()
    .from(pengumumanPortal)
    .where(
      profil.idCabang
        ? and(eq(pengumumanPortal.isAktif, true), eq(pengumumanPortal.idCabang, profil.idCabang))
        : eq(pengumumanPortal.isAktif, true)
    )
    .orderBy(desc(pengumumanPortal.tanggal));
    
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  
  const pengumuman = allPengumuman.filter(p => p.tanggal >= sevenDaysAgo);
    
  // Fetch specific notifications for this santri
  const notifikasi = await db.select()
    .from(notifikasiPortal)
    .where(eq(notifikasiPortal.idSantri, profil.id))
    .orderBy(desc(notifikasiPortal.tanggal));
  
  return (
    <DashboardOrtuClient
      profil={profil}
      keuangan={keuangan}
      pengumuman={pengumuman}
      notifikasi={notifikasi}
      lockedFeatures={lockedFeatures}
    />
  );
}
