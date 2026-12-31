import { requireAdminPage } from "@/lib/auth-guard";
import { getDaftarPerizinan } from "./actions";
import { LaporanPerizinanClient } from "./LaporanPerizinanClient";

export const dynamic = "force-dynamic";

export default async function LaporanPerizinanPage() {
  await requireAdminPage({ feature: "laporan.perizinan" });
  // Fetch initial data (default: semua)
  const data = await getDaftarPerizinan("semua");

  return <LaporanPerizinanClient initialData={data} />;
}
