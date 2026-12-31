import { ReactNode } from "react";
import Link from "next/link";
import { MoonStar, ArrowLeft, AlertTriangle } from "lucide-react";
import { getActiveSleepBannerInfo } from "@/lib/libur";
import { formatDateTimeID } from "@/lib/date";
import { getKioskOrAdminSession, enforceCabangFilter } from "@/lib/auth-guard";
import { getRequestTenantSlug } from "@/lib/tenant-context";
import { getTenantBySlug, getTenantLockedFeaturesById } from "@/lib/tenant";
import { KioskFeatureProvider } from "./KioskContext";

export async function KioskSleepOverlay({ children }: { children: ReactNode }) {
  const [{ adminSession, kioskIdCabang }, slug] = await Promise.all([
    getKioskOrAdminSession(),
    getRequestTenantSlug(),
  ]);
  let effectiveCabang: string | null = null;
  if (slug) {
    const tenant = await getTenantBySlug(slug);
    effectiveCabang = tenant?.id ?? null;
  } else if (adminSession) {
    effectiveCabang = enforceCabangFilter(adminSession);
  } else if (kioskIdCabang) {
    effectiveCabang = kioskIdCabang;
  }

  const [activeSleep, lockedFeatures] = await Promise.all([
    getActiveSleepBannerInfo(new Date(), effectiveCabang),
    getTenantLockedFeaturesById(effectiveCabang),
  ]);
  const homeHref = slug ? `/l/${slug}` : "/";

  if (!activeSleep) {
    return (
      <KioskFeatureProvider lockedFeatures={lockedFeatures}>
        {children}
      </KioskFeatureProvider>
    );
  }

  const mulaiStr = formatDateTimeID(activeSleep.mulai);
  const selesaiStr = formatDateTimeID(activeSleep.selesai);

  if (activeSleep.termasukGuru) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-5">
          <div className="w-20 h-20 mx-auto rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
            <MoonStar className="w-10 h-10 text-amber-400" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight">Mode Libur / Sleep Aktif</h1>
            <p className="text-amber-300 font-semibold text-base">{activeSleep.keterangan}</p>
            <p className="text-sm text-slate-300 leading-relaxed">
              Absensi santri &amp; guru dinonaktifkan sementara pada periode:
            </p>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 text-sm space-y-1">
            <div className="text-slate-400 text-xs uppercase tracking-wider font-semibold">Periode Libur (WIB)</div>
            <div className="font-mono font-semibold text-white">{mulaiStr} WIB</div>
            <div className="text-slate-500 text-xs">sampai dengan</div>
            <div className="font-mono font-semibold text-emerald-400">{selesaiStr} WIB</div>
          </div>
          <p className="text-xs text-slate-400">
            Sistem KBM dan pencatatan absensi akan aktif kembali secara otomatis setelah waktu selesai.
          </p>
          <Link
            href={homeHref}
            className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    );
  }

  return (
    <KioskFeatureProvider lockedFeatures={lockedFeatures}>
      <div className="relative min-h-screen">
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-xl pointer-events-none">
          <div className="bg-amber-500/95 text-slate-950 px-4 py-2.5 rounded-xl shadow-lg border border-amber-300 flex items-center gap-3 text-xs sm:text-sm font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>Libur Santri:</strong> {activeSleep.keterangan} (s.d. {selesaiStr} WIB). Absensi guru tetap aktif.
            </span>
          </div>
        </div>
        {children}
      </div>
    </KioskFeatureProvider>
  );
}
