import Link from "next/link";
import { Lock, ArrowLeft } from "lucide-react";
import { FEATURE_BY_KEY, type FeatureKey } from "@/lib/features";
import { getAdminSession } from "@/lib/auth-guard";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function FiturTerkunciPage({
  searchParams,
}: {
  searchParams: Promise<{ feature?: string }>;
}) {
  const session = await getAdminSession();
  if (!session) {
    redirect("/login");
  }

  const sp = await searchParams;
  const featureKey = sp.feature as FeatureKey | undefined;
  const featureDef = featureKey && featureKey in FEATURE_BY_KEY ? FEATURE_BY_KEY[featureKey] : null;

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border bg-card text-card-foreground p-8 text-center shadow-sm space-y-4">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500">
          <Lock className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold">Fitur Terkunci</h1>
        <p className="text-sm text-muted-foreground leading-relaxed">
          {featureDef ? (
            <>
              Akses ke fitur <span className="font-semibold text-foreground">{featureDef.label}</span>{" "}
              saat ini tidak aktif pada paket layanan lembaga Anda.
            </>
          ) : (
            "Akses ke halaman ini saat ini dikunci pada paket layanan lembaga Anda."
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          Silakan hubungi penyedia layanan apabila Anda ingin mengaktifkan atau menambah fitur ini.
        </p>
        <div className="pt-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity"
          >
            <ArrowLeft className="w-4 h-4" /> Kembali ke Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
