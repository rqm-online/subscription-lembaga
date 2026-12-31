export const dynamic = "force-dynamic";
import { requireAdminPage } from "@/lib/auth-guard";
import { PembayaranClient } from "./PembayaranClient";

export default async function PembayaranPage({
  searchParams,
}: {
  searchParams: Promise<{ idSantri?: string; bulan?: string; tahun?: string }>;
}) {
  await requireAdminPage({ feature: "keuangan.pembayaran" });
  const params = await searchParams;
  const parsedBulan = Number(params.bulan);
  const parsedTahun = Number(params.tahun);

  const initialPrefill =
    params.idSantri || (parsedBulan >= 1 && parsedBulan <= 12) || parsedTahun >= 2000
      ? {
          idSantri: params.idSantri || undefined,
          bulan: parsedBulan >= 1 && parsedBulan <= 12 ? parsedBulan : undefined,
          tahun: parsedTahun >= 2000 ? parsedTahun : undefined,
        }
      : undefined;

  return <PembayaranClient initialPrefill={initialPrefill} />;
}
