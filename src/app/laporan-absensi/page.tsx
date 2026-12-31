import { requireAdminPage } from "@/lib/auth-guard";
import { getLaporanAbsensi } from "./actions";
import { LaporanClient } from "./LaporanClient";

export const dynamic = "force-dynamic";

export default async function LaporanAbsensiPage() {
  await requireAdminPage({ feature: "laporan.hadir" });
  // Ambil data default: hari ini
  const initialData = await getLaporanAbsensi("hari_ini");

  return <LaporanClient initialData={initialData} />;
}
