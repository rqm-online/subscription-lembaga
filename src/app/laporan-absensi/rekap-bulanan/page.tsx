import { requireAdminPage } from "@/lib/auth-guard";
import { RekapBulananClient } from "./RekapBulananClient";

export const dynamic = "force-dynamic";

export default async function RekapBulananPage() {
  await requireAdminPage({ feature: "laporan.rekap_bulanan" });

  return <RekapBulananClient />;
}
