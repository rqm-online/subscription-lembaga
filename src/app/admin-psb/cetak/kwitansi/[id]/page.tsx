export const dynamic = "force-dynamic";

import { db } from "@/db";
import { pendaftar, pengaturanProfil } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/auth-guard";
import { KwitansiMultiClient } from "../../_components/KwitansiMultiClient";

export default async function CetakKwitansiPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;

  const [data] = await db
    .select({ id: pendaftar.id, namaLengkap: pendaftar.namaLengkap })
    .from(pendaftar)
    .where(eq(pendaftar.id, id));

  if (!data) return notFound();

  const allCandidates = await db
    .select({ id: pendaftar.id, namaLengkap: pendaftar.namaLengkap })
    .from(pendaftar)
    .orderBy(asc(pendaftar.namaLengkap));

  const [profil] = await db
    .select({
      namaRumahQuran: pengaturanProfil.namaRumahQuran,
      urlLogo: pengaturanProfil.urlLogo,
    })
    .from(pengaturanProfil)
    .limit(1);

  return (
    <KwitansiMultiClient
      initialSelected={[data]}
      allCandidates={allCandidates}
      profil={profil}
    />
  );
}
