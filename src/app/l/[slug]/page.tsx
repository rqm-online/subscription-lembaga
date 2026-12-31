import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { pengaturanProfil } from "@/db/schema";
import { getHomePageConfig } from "@/app/admin-halaman-depan/actions";
import { HomePageRenderer } from "@/components/home/HomePageRenderer";
import { getTenantBySlug, getTenantLockedFeatures } from "@/lib/tenant";
import { checkPublicTenantAvailability } from "@/lib/tenant-context";
import { isFeatureLocked } from "@/lib/features";
import { AlertTriangle } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function LembagaLandingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tenant = await getTenantBySlug(slug);
  if (!tenant) {
    notFound();
  }

  const availability = checkPublicTenantAvailability(tenant);
  if (!availability.allowed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-8 text-center space-y-3">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">{availability.title}</h1>
          <p className="text-sm text-slate-600">{availability.message}</p>
        </div>
      </div>
    );
  }

  const [[profil], homeConfig] = await Promise.all([
    db
      .select()
      .from(pengaturanProfil)
      .where(eq(pengaturanProfil.idCabang, tenant.id))
      .limit(1),
    getHomePageConfig(tenant.id, tenant.namaCabang),
  ]);

  const lockedFeatures = getTenantLockedFeatures(tenant);

  return (
    <HomePageRenderer
      config={homeConfig}
      lockedFeatures={lockedFeatures}
      profil={{
        namaRumahQuran: profil?.namaRumahQuran || tenant.namaCabang,
        urlLogo: profil?.urlLogo || "",
        isPsbAktif: (profil?.isPsbAktif ?? true) && !isFeatureLocked(lockedFeatures, "db.psb"),
        isCountdownAktif:
          (profil?.isCountdownAktif ?? false) && !isFeatureLocked(lockedFeatures, "db.psb"),
        batasWaktuPsb: profil?.batasWaktuPsb ?? null,
      }}
    />
  );
}
