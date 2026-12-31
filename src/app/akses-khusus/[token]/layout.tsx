import { ReactNode } from "react";
import { notFound } from "next/navigation";
import { validateSuperadminGateToken } from "@/lib/superadmin-gate";

export const dynamic = "force-dynamic";

export default async function SecretSuperadminGateLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!validateSuperadminGateToken(token)) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {children}
    </div>
  );
}
