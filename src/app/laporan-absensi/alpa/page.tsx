import { requireAdminPage } from "@/lib/auth-guard";
import LaporanAlpaClient from "./LaporanAlpaClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Laporan Alpa",
};

export default async function LaporanAlpaPage() {
  await requireAdminPage({ feature: "laporan.alpa" });
  return <LaporanAlpaClient />;
}
