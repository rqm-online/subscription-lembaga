import { ReactNode } from "react";
import { getOrtuSession } from "../actions";
import { redirect } from "next/navigation";
import { BottomNavOrtu } from "@/components/BottomNavOrtu";
import { ThemeProvider } from "./ThemeProvider";
import { getTenantBasePathFromHeaders } from "@/lib/tenant-context";
import { getTenantLockedFeaturesById } from "@/lib/tenant";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const basePath = await getTenantBasePathFromHeaders();
  const profil = await getOrtuSession();

  if (!profil) {
    redirect(`${basePath}/portal-ortu/login`);
  }

  const lockedFeatures = await getTenantLockedFeaturesById(profil.idCabang);

  return (
    <ThemeProvider>
      <div className="bg-[var(--bg-canvas)] h-screen overflow-hidden transition-colors duration-200">
        <div className="max-w-md mx-auto bg-[var(--bg-canvas)] h-full relative shadow-2xl flex flex-col transition-colors duration-200">
          <main className="flex-1 overflow-y-auto w-full pb-20 relative">
            {children}
          </main>

          <BottomNavOrtu lockedFeatures={lockedFeatures} />
        </div>
      </div>
    </ThemeProvider>
  );
}
