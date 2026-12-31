import { requireAdminPage } from "@/lib/auth-guard";
import { getSemuaMutabaahAdmin } from "./actions";
import { MutabaahAdminClient } from "./MutabaahAdminClient";

export const dynamic = "force-dynamic";

export default async function AdminMutabaahPage() {
  await requireAdminPage({ feature: "mutabaah.riwayat" });
  const res = await getSemuaMutabaahAdmin();
  return <MutabaahAdminClient data={res.data || []} />;
}
