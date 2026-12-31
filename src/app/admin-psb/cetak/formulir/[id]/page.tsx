export const dynamic = "force-dynamic";

import { db } from "@/db";
import { pendaftar, pengaturanProfil } from "@/db/schema";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/PrintButton";
import { requireAdminPage } from "@/lib/auth-guard";
import { A4PrintStyles } from "../../_components/A4PrintStyles";
import { FormulirSheet } from "../../_components/FormulirSheet";

export default async function CetakFormulirPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const [data] = await db.select().from(pendaftar).where(eq(pendaftar.id, id));
  const [profil] = await db
    .select({
      namaRumahQuran: pengaturanProfil.namaRumahQuran,
      urlLogo: pengaturanProfil.urlLogo,
    })
    .from(pengaturanProfil)
    .limit(1);

  if (!data) return notFound();

  return (
    <div className="min-h-screen print:min-h-0 bg-slate-100 print:bg-white py-6 print:py-0">
      <A4PrintStyles padding="9mm 12mm" />

      <div className="print:hidden max-w-[210mm] mx-auto mb-5 bg-white rounded-2xl shadow-sm border border-slate-200 px-5 py-4 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-[#001542]">Preview Formulir Pendaftaran</h1>
          <p className="text-xs text-slate-500">
            Nuansa Mujaddid — ukuran presisi <strong>1 lembar A4 Portrait (21 cm × 29,7 cm)</strong>.
          </p>
        </div>
        <PrintButton className="px-5 py-2.5 bg-[#001542] hover:bg-[#0c2a6e] text-white rounded-xl font-bold text-sm shadow-md transition-colors shrink-0">
          Print Formulir
        </PrintButton>
      </div>

      <FormulirSheet data={data} profil={profil} isLast />
    </div>
  );
}
