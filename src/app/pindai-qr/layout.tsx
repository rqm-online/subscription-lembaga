import { ReactNode } from "react";
import { requireKioskOrAdminPage } from "@/lib/auth-guard";
import { KioskSleepOverlay } from "@/components/KioskSleepOverlay";

export const dynamic = "force-dynamic";

export default async function KioskLayout({ children }: { children: ReactNode }) {
  await requireKioskOrAdminPage({ feature: "kiosk.qr" });
  return (
    <div data-theme-exempt="pindai-qr" className="min-h-screen">
      <KioskSleepOverlay>{children}</KioskSleepOverlay>
    </div>
  );
}
