export const dynamic = "force-dynamic";

import { db } from "@/db";
import { pendaftar, pengaturanProfil } from "@/db/schema";
import { asc } from "drizzle-orm";
import { requireAdminPage } from "@/lib/auth-guard";
import { KwitansiMultiClient } from "../_components/KwitansiMultiClient";

export default async function CetakKwitansiBatchPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  await requireAdminPage();
  const { ids: rawIds } = await searchParams;
  const parsedIds = (rawIds ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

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

  const initialSelected =
    parsedIds.length > 0
      ? parsedIds
          .map((id) => allCandidates.find((c) => c.id === id))
          .filter((c): c is NonNullable<typeof c> => Boolean(c))
      : [];

  return (
    <KwitansiMultiClient
      initialSelected={initialSelected}
      allCandidates={allCandidates}
      profil={profil}
    />
  );
}
