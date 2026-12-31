import { redirect } from "next/navigation";
import { getGuruDashboardData } from "./actions";
import { PortalGuruClient } from "./PortalGuruClient";
import { getTenantBasePathFromHeaders } from "@/lib/tenant-context";

export const dynamic = "force-dynamic";

export default async function PortalGuruPage() {
  const basePath = await getTenantBasePathFromHeaders();
  const data = await getGuruDashboardData();

  if (!data) {
    redirect(`${basePath}/portal-guru/login`);
  }

  return <PortalGuruClient initialData={data} />;
}
