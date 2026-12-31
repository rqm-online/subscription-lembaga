export const dynamic = "force-dynamic";

import { db } from "@/db";
import { pendaftar, pengaturanProfil } from "@/db/schema";
import { desc, inArray, ne } from "drizzle-orm";
import { PrintButton } from "@/components/PrintButton";
import { requireAdminPage } from "@/lib/auth-guard";
import { A4PrintStyles } from "../_components/A4PrintStyles";
import { FormulirSheet } from "../_components/FormulirSheet";

export default async function CetakFormulirBatchPage({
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

  const [profil] = await db
    .select({
      namaRumahQuran: pengaturanProfil.namaRumahQuran,
      urlLogo: pengaturanProfil.urlLogo,
    })
    .from(pengaturanProfil)
    .limit(1);

  const rows =
    parsedIds.length > 0
      ? await db.select().from(pendaftar).where(inArray(pendaftar.id, parsedIds))
      : await db
          .select()
          .from(pendaftar)
          .where(ne(pendaftar.status, "diterima"))
          .orderBy(desc(pendaftar.tanggalDaftar));

  // Preserve requested order when ids are provided
  const ordered =
    parsedIds.length > 0
      ? parsedIds
          .map((id) => rows.find((r) => r.id === id))
          .filter((r): r is NonNullable<typeof r> => Boolean(r))
      : rows;

  return (
    <div className="min-h-screen print:min-h-0 bg-slate-100 print:bg-white py-6 print:py-0">
      <A4PrintStyles padding="9mm 12mm" />

      <div className="print:hidden max-w-[210mm] mx-auto mb-5 bg-white rounded-2xl shadow-sm border border-slate-200 px-5 py-4 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-[#001542]">
            Cetak Massal Formulir Pendaftaran ({ordered.length} Santri)
          </h1>
          <p className="text-xs text-slate-500">
            Nuansa Mujaddid — setiap calon santri tepat <strong>1 lembar A4 Portrait (21 cm × 29,7 cm)</strong>.
          </p>
        </div>
        <PrintButton className="px-5 py-2.5 bg-[#001542] hover:bg-[#0c2a6e] text-white rounded-xl font-bold text-sm shadow-md transition-colors shrink-0">
          Print {ordered.length} Formulir
        </PrintButton>
      </div>

      {ordered.length === 0 ? (
        <div className="max-w-[210mm] mx-auto bg-white rounded-xl p-10 text-center text-slate-500 border border-dashed border-slate-300">
          Tidak ada data calon santri yang ditemukan untuk dicetak.
        </div>
      ) : (
        ordered.map((data, idx) => (
          <FormulirSheet
            key={data.id}
            data={data}
            profil={profil}
            isLast={idx === ordered.length - 1}
          />
        ))
      )}
    </div>
  );
}
