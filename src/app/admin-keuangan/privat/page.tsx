import { db } from "@/db";
import { santriPrivat, keuanganPrivat } from "@/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import GenerateTagihanButton from "./GenerateTagihanButton";
import { PrivatTagihanTable } from "./PrivatTagihanTable";
import { enforceCabangFilter, requireAdminPage } from "@/lib/auth-guard";
import { getWibDateParts } from "@/lib/date";

export const dynamic = "force-dynamic";

export default async function KeuanganPrivatPage({ searchParams }: { searchParams: Promise<{ bulan?: string, tahun?: string }> }) {
  const session = await requireAdminPage({ feature: "keuangan.privat" });
  const enforcedCabang = enforceCabangFilter(session);
  const sp = await searchParams;
  const wib = getWibDateParts();
  const parsedBulan = sp.bulan ? parseInt(sp.bulan, 10) : wib.month;
  const parsedTahun = sp.tahun ? parseInt(sp.tahun, 10) : wib.year;
  const currentBulan = !isNaN(parsedBulan) && parsedBulan >= 1 && parsedBulan <= 12 ? parsedBulan : wib.month;
  const currentTahun = !isNaN(parsedTahun) && parsedTahun >= 2000 ? parsedTahun : wib.year;

  const dataTagihan = await db.select({
    id: keuanganPrivat.id,
    bulan: keuanganPrivat.bulan,
    tahun: keuanganPrivat.tahun,
    nominalTagihan: keuanganPrivat.nominalTagihan,
    status: keuanganPrivat.status,
    tanggalLunas: keuanganPrivat.tanggalLunas,
    santri: {
      namaLengkap: santriPrivat.namaLengkap,
      nomorInduk: santriPrivat.nomorInduk
    }
  }).from(keuanganPrivat)
    .innerJoin(santriPrivat, eq(keuanganPrivat.idSantriPrivat, santriPrivat.id))
    .where(
      enforcedCabang
        ? and(eq(keuanganPrivat.bulan, currentBulan), eq(keuanganPrivat.tahun, currentTahun), eq(santriPrivat.idCabang, enforcedCabang))
        : and(eq(keuanganPrivat.bulan, currentBulan), eq(keuanganPrivat.tahun, currentTahun))
    )
    .orderBy(desc(keuanganPrivat.status));

  const totalTagihan = dataTagihan.reduce((acc, curr) => acc + curr.nominalTagihan, 0);
  const totalLunas = dataTagihan.filter(t => t.status === 'lunas').reduce((acc, curr) => acc + curr.nominalTagihan, 0);

  const namaBulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Tagihan Privat</h2>
          <p className="text-muted-foreground">Manajemen SPP/Flat-rate bulanan santri privat.</p>
        </div>
        <GenerateTagihanButton bulan={currentBulan} tahun={currentTahun} namaBulan={namaBulan[currentBulan - 1]} />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Bulan Aktif</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{namaBulan[currentBulan - 1]} {currentTahun}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Potensi Tagihan</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">Rp {totalTagihan.toLocaleString('id-ID')}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Lunas</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">Rp {totalLunas.toLocaleString('id-ID')}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Daftar Tagihan Santri</CardTitle>
          <CardDescription>Menampilkan daftar tagihan pada periode terpilih.</CardDescription>
        </CardHeader>
        <CardContent>
          <PrivatTagihanTable data={dataTagihan} />
        </CardContent>
      </Card>
    </div>
  );
}
