"use client";

import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Loader2, KeyRound } from "lucide-react";
import { verifyPasswordAbsen } from "./actions";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTenantBasePath } from "@/lib/tenant-path";

export function AksesAbsenClient({
  tenantSlug,
  namaLembaga,
  defaultKioskPath = "/pindai-qr",
}: {
  tenantSlug?: string;
  namaLembaga?: string;
  defaultKioskPath?: string;
}) {
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const basePath = useTenantBasePath() || (tenantSlug ? `/l/${tenantSlug}` : "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const res = await verifyPasswordAbsen(password, tenantSlug);
    if (res.success) {
      router.push(`${basePath}${res.redirectPath || defaultKioskPath}`);
    } else {
      setError(res.message || "Password salah");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-2">
          <div className="flex justify-center mb-2">
            <div className="h-16 w-16 bg-blue-100 rounded-full flex items-center justify-center">
              <KeyRound className="h-8 w-8 text-blue-600" />
            </div>
          </div>
          {namaLembaga && (
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
              {namaLembaga}
            </p>
          )}
          <CardTitle className="text-2xl">Akses Pemindaian</CardTitle>
          <CardDescription>Masukkan password akses absensi untuk mengaktifkan perangkat pemindai (Kiosk Mode).</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Password Akses</Label>
              <Input
                type="password"
                placeholder="Masukkan password..."
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
              />
            </div>
            {error && <p className="text-red-500 text-sm">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Buka Akses
            </Button>
          </form>

          <div className="mt-6 text-center">
            <Link href={basePath || "/"} className="text-sm text-slate-500 hover:text-slate-700 underline">
              Kembali ke Beranda
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
