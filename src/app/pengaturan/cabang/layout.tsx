import { ReactNode } from "react";
import { requireAdminPage } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

export default async function CabangLayout({ children }: { children: ReactNode }) {
  await requireAdminPage({ headAdminOnly: true });
  return <>{children}</>;
}
