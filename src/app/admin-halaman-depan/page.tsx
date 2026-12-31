import { requireAdminPage } from "@/lib/auth-guard";
import { getAdminHomePageData } from "./actions";
import { AdminHalamanDepanClient } from "./AdminHalamanDepanClient";

export const dynamic = "force-dynamic";

export default async function AdminHalamanDepanPage() {
  await requireAdminPage({ feature: "system.halaman_depan" });
  const { homeConfig, profil } = await getAdminHomePageData();

  return <AdminHalamanDepanClient initialConfig={homeConfig} profil={profil} />;
}
