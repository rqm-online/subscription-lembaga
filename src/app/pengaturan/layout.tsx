import { ReactNode } from "react";
import { requireAdminPage } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

export default async function AdminSectionLayout({ children }: { children: ReactNode }) {
  await requireAdminPage({ feature: "system.pengaturan" });
  return <>{children}</>;
}
