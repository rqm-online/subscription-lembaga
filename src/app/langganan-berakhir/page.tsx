"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AlertTriangle, LogOut } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";

function LanggananBerakhirContent() {
  const params = useSearchParams();
  const reason = params.get("reason") || "expired";

  const title =
    reason === "inactive"
      ? "Akun Lembaga Dinonaktifkan"
      : reason === "unassigned"
      ? "Lembaga Belum Terhubung"
      : "Masa Berlangganan Berakhir";

  const description =
    reason === "inactive"
      ? "Layanan untuk lembaga Anda sedang dinonaktifkan sementara. Seluruh data santri, absensi, dan keuangan tetap aman."
      : reason === "unassigned"
      ? "Akun admin Anda belum terhubung ke lembaga aktif. Silakan hubungi penyedia layanan."
      : "Masa aktif paket berlangganan bulanan lembaga Anda telah berakhir. Seluruh data tetap tersimpan aman dan akan langsung aktif kembali setelah perpanjangan.";

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-8 text-center space-y-4">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-600 leading-relaxed">{description}</p>
        <div className="pt-2">
          <Button
            variant="outline"
            onClick={async () => {
              await authClient.signOut();
              window.location.href = "/login";
            }}
            className="gap-2"
          >
            <LogOut className="w-4 h-4" /> Keluar dari Akun
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function LanggananBerakhirPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <LanggananBerakhirContent />
    </Suspense>
  );
}
