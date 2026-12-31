"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { verifySuperadminLogin } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { KeyRound, Loader2 } from "lucide-react";

export function SuperadminLoginClient({ gateToken }: { gateToken: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const trimmed = email.trim().toLowerCase().replace(/\s+/g, "");
      const formattedEmail = trimmed.includes("@")
        ? trimmed
        : `${trimmed}@rumahquran.com`;

      const res = await authClient.signIn.email({
        email: formattedEmail,
        password,
      });

      if (res.error) {
        setError(res.error.message || "Kredensial tidak valid.");
        return;
      }

      const check = await verifySuperadminLogin(gateToken);
      if (!check.allowed) {
        setError(check.error || "Akses ditolak.");
        return;
      }

      router.refresh();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat masuk."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-950">
      <Card className="w-full max-w-md bg-slate-900 border-slate-800 text-slate-100">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <KeyRound className="w-7 h-7" />
          </div>
          <CardTitle className="text-xl font-bold text-white">Konsol Pemilik Platform</CardTitle>
          <CardDescription className="text-slate-400">
            Masuk dengan akun Superadmin terverifikasi.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-sm">
                {error}
              </div>
            )}
            <div className="space-y-1.5">
              <Label className="text-slate-300">Email / Username</Label>
              <Input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="superadmin"
                className="bg-slate-950 border-slate-700 text-white"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-slate-300">Kata Sandi</Label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="bg-slate-950 border-slate-700 text-white"
                required
              />
            </div>
            <Button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Masuk Konsol
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
