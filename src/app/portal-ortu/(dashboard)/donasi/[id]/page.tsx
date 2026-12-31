export const dynamic = "force-dynamic";
import { getDetailProgramDonasi } from "../actions";
import DonasiDetailClient from "./DonasiDetailClient";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { cabang } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getOrtuSession } from "../../../actions";
import { getTenantBasePathFromHeaders } from "@/lib/tenant-context";
import { PublicTenantUnavailable } from "@/components/PublicTenantUnavailable";
import { isFeatureLocked } from "@/lib/features";
import { getTenantLockedFeaturesById } from "@/lib/tenant";

export default async function DonasiDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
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

  const idSantri = profil.id;
  const [res, paymentRow] = await Promise.all([
    getDetailProgramDonasi(id),
    profil.idCabang
      ? db
          .select({
            qrisStaticPayload: cabang.qrisStaticPayload,
            namaBank: cabang.namaBank,
            nomorRekening: cabang.nomorRekening,
            atasNamaRekening: cabang.atasNamaRekening,
          })
          .from(cabang)
          .where(eq(cabang.id, profil.idCabang))
          .limit(1)
          .then((rows) => rows[0] || null)
      : Promise.resolve(null),
  ]);

  if (!res.success || !res.data) {
    return <div className="p-8 text-center text-slate-500">Program tidak ditemukan: {res.message}</div>;
  }

  return (
    <DonasiDetailClient
      program={res.data}
      donaturs={res.donaturs || []}
      idSantri={idSantri}
      namaSantri={profil.namaLengkap}
      paymentConfig={{
        qrisStaticPayload: paymentRow?.qrisStaticPayload || null,
        namaBank: paymentRow?.namaBank || null,
        nomorRekening: paymentRow?.nomorRekening || null,
        atasNamaRekening: paymentRow?.atasNamaRekening || null,
      }}
    />
  );
}
