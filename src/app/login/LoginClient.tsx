"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen, Loader2 } from "lucide-react";

import { verifyPublicAdminLogin } from "./actions";

export default function LoginClient({
  initialLogoUrl = null,
  tenantSlug,
  namaLembaga = null,
}: {
  initialLogoUrl?: string | null;
  tenantSlug?: string;
  namaLembaga?: string | null;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const cleanInput = email.trim().toLowerCase().replace(/\s+/g, '');
      const formattedEmail = cleanInput.includes("@") ? cleanInput : `${cleanInput}@rumahquran.com`;

      const { error } = await authClient.signIn.email({
        email: formattedEmail,
        password
      });

      if (error) {
        setError(error.message || "Gagal masuk. Periksa kembali kredensial Anda.");
        setLoading(false);
        return;
      }

      const check = await verifyPublicAdminLogin(tenantSlug);
      if (!check.allowed) {
        setError(check.error || "Akses ditolak.");
        setLoading(false);
        return;
      }

      window.location.assign("/dashboard");
    } catch {
      setError("Terjadi gangguan koneksi saat mencoba masuk. Silakan coba lagi.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-2 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 bg-primary text-primary-foreground rounded-2xl flex items-center justify-center overflow-hidden shadow-sm">
              {initialLogoUrl ? (
                <img src={initialLogoUrl} alt={namaLembaga || "Logo"} className="w-full h-full object-contain bg-white" />
              ) : (
                <BookOpen className="w-10 h-10" />
              )}
            </div>
          </div>
          {namaLembaga && (
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              {namaLembaga}
            </p>
          )}
          <CardTitle className="text-2xl font-bold">Masuk Pengurus</CardTitle>
          <CardDescription>
            {namaLembaga
              ? `Masukkan email dan kata sandi pengurus ${namaLembaga}.`
              : "Masukkan email dan kata sandi Anda untuk mengakses sistem."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            {error && (
              <div className="p-3 text-sm text-red-500 bg-red-50 rounded-md">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email / Username</Label>
              <Input 
                id="email" 
                type="text" 
                placeholder="admin" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required 
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Kata Sandi</Label>
              <Input 
                id="password" 
                type="password" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required 
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Memproses...
                </>
              ) : (
                "Masuk"
              )}
            </Button>
          </form>
          {tenantSlug && (
            <div className="mt-5 text-center">
              <Link
                href={`/l/${tenantSlug}`}
                className="text-xs text-muted-foreground hover:text-foreground underline"
              >
                Kembali ke Halaman Depan Lembaga
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
