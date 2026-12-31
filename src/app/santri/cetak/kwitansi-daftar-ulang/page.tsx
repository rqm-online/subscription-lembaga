export const dynamic = "force-dynamic";

import { db } from "@/db";
import { halaqoh, pengaturanProfil, santri } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { requireAdminPage } from "@/lib/auth-guard";
import {
  KwitansiMultiClient,
  type KwitansiCandidate,
} from "@/app/admin-psb/cetak/_components/KwitansiMultiClient";
import { getShortInvoiceNo } from "@/app/admin-psb/cetak/_components/print-types";

export default async function CetakKwitansiDaftarUlangPage({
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

  const [santriRows, halaqohRows, profilRows] = await Promise.all([
    db
      .select({
        id: santri.id,
        namaLengkap: santri.namaLengkap,
        nomorInduk: santri.nomorInduk,
        idHalaqoh: santri.idHalaqoh,
      })
      .from(santri)
      .where(eq(santri.statusSantri, "aktif"))
      .orderBy(asc(santri.namaLengkap)),
    db
      .select({ id: halaqoh.id, namaHalaqoh: halaqoh.namaHalaqoh })
      .from(halaqoh)
      .orderBy(asc(halaqoh.namaHalaqoh)),
    db
      .select({
        namaRumahQuran: pengaturanProfil.namaRumahQuran,
        urlLogo: pengaturanProfil.urlLogo,
      })
      .from(pengaturanProfil)
      .limit(1),
  ]);

  const halaqohNameMap = new Map<string, string>(
    halaqohRows.map((h) => [h.id, h.namaHalaqoh])
  );

  // Urutkan berdasarkan nama halaqah lalu nama santri agar rapi saat dipotong & dibagikan
  const sortedSantri = [...santriRows].sort((a, b) => {
    const ha = (a.idHalaqoh ? halaqohNameMap.get(a.idHalaqoh) : "") || "ZZZ";
    const hb = (b.idHalaqoh ? halaqohNameMap.get(b.idHalaqoh) : "") || "ZZZ";
    if (ha !== hb) return ha.localeCompare(hb, "id");
    return a.namaLengkap.localeCompare(b.namaLengkap, "id");
  });

  const allCandidates: KwitansiCandidate[] = sortedSantri.map((s) => {
    const namaHalaqoh = s.idHalaqoh ? halaqohNameMap.get(s.idHalaqoh) : undefined;
    const nisClean = s.nomorInduk?.trim();
    const noKwitansi = nisClean ? `DU-${nisClean}` : `DU-${getShortInvoiceNo(s.id)}`;
    return {
      id: s.id,
      namaLengkap: s.namaLengkap,
      noKwitansi,
      subtitle: [nisClean, namaHalaqoh].filter(Boolean).join(" • ") || noKwitansi,
      idHalaqoh: s.idHalaqoh,
      defaultCatatan: namaHalaqoh ? `Halaqah: ${namaHalaqoh}` : "",
    };
  });

  const initialSelected =
    parsedIds.length > 0
      ? parsedIds
          .map((id) => allCandidates.find((c) => c.id === id))
          .filter((c): c is NonNullable<typeof c> => Boolean(c))
      : allCandidates;

  const yearNow = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
    }).format(new Date())
  );

  return (
    <KwitansiMultiClient
      initialSelected={initialSelected}
      allCandidates={allCandidates}
      profil={profilRows[0]}
      modeTitle="Kwitansi Daftar Ulang Santri Aktif"
      candidateLabel="santri aktif"
      defaultKeperluan={`Daftar Ulang Santri ${yearNow}-${yearNow + 1}`}
      defaultTotal=""
      defaultSejumlah=""
      halaqohOptions={halaqohRows}
    />
  );
}
