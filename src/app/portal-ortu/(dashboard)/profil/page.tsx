import { getOrtuSession } from "../../actions";
import { redirect } from "next/navigation";
import { ProfilClient } from "./ProfilClient";
import { db } from "@/db";
import { santri } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getTenantBasePathFromHeaders } from "@/lib/tenant-context";

export const dynamic = "force-dynamic";

export default async function ProfilOrtuPage() {
  const basePath = await getTenantBasePathFromHeaders();
  const profil = await getOrtuSession();
  
  if (!profil) {
    redirect(`${basePath}/portal-ortu/login`);
  }

  const [santriData] = await db.select().from(santri).where(eq(santri.id, profil.id));

  return <ProfilClient profil={profil} santriData={santriData} />;
}
