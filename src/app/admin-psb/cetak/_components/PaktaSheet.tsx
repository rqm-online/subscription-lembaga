import {
  getDisplayBrandName,
  getFormattedLongDateWib,
  type PendaftarPrintData,
  type ProfilPrintData,
} from "./print-types";

export function PaktaSheet({
  data,
  profil,
  isLast = true,
}: {
  data: PendaftarPrintData;
  profil?: ProfilPrintData | null;
  isLast?: boolean;
}) {
  const brandName = getDisplayBrandName(profil);
  const formattedDate = getFormattedLongDateWib();

  return (
    <section
      className="a4-sheet bg-white text-slate-900 font-serif flex flex-col justify-between"
      style={{
        pageBreakAfter: isLast ? "auto" : "always",
        breakAfter: isLast ? "auto" : "page",
      }}
    >
      {/* Top Accent Mujaddid */}
      <div>
        <div className="h-[3.5mm] w-full bg-[#001542] flex mb-[6mm]">
          <div className="w-[38%] h-full bg-[#0284c7]" />
          <div className="w-[10%] h-full bg-[#38bdf8]" />
        </div>

        {/* Header / Kop Surat Mujaddid */}
        <div className="flex items-center gap-5 mb-[4mm]">
          <div className="w-[24mm] h-[24mm] flex items-center justify-center shrink-0 rounded-lg overflow-hidden">
            {profil?.urlLogo ? (
              <img src={profil.urlLogo} alt="Logo Mujaddid" className="w-full h-full object-contain" />
            ) : (
              <div className="w-full h-full rounded-full border-2 border-[#0284c7] flex items-center justify-center overflow-hidden">
                <div className="text-[8px] font-bold text-[#001542] text-center leading-tight">
                  RUMAH QUR&apos;AN
                  <br />
                  MUJADDID
                </div>
              </div>
            )}
          </div>
          <div className="flex-1 text-center">
            <h1 className="text-[19pt] font-bold text-[#001542] tracking-wide mb-1 uppercase font-sans">
              {brandName}
            </h1>
            <p className="italic text-[9.5pt] leading-snug text-slate-700 font-sans">
              Jln. Pembangunan Kp. Karang Mulya RT 03/01 Ds. Sukajaya
              <br />
              Kec. Tarogong Kidul Kab. Garut 44151
            </p>
            <p className="text-[9.5pt] font-semibold text-[#0284c7] mt-1 font-sans">
              WhatsApp: 0813-9494-0401 &nbsp;|&nbsp; Instagram: @rumahquranmujaddid
            </p>
          </div>
        </div>

        {/* Double Line Border Navy Mujaddid */}
        <div className="border-b-4 border-double border-[#001542] mb-[10mm] w-full" />

        {/* Title */}
        <div className="text-center mb-[10mm]">
          <h2 className="text-[14pt] font-bold text-[#001542] tracking-wide">
            PAKTA INTEGRITAS DAN TATA TERTIB SANTRI
          </h2>
          <h2 className="text-[13pt] font-bold text-[#0284c7] uppercase mt-1">
            {brandName}
          </h2>
          <div className="w-[45mm] h-[1mm] bg-[#0284c7] mx-auto mt-2.5 rounded-full" />
        </div>

        {/* Content */}
        <div className="text-[11.5pt] leading-[1.7] text-justify space-y-[5mm]">
          <p>
            Yang bertanda tangan di bawah ini, saya selaku orang tua/wali dari:
          </p>

          <div className="flex items-end bg-[#f0f6fc] border border-[#cbd5e1] rounded-md px-4 py-3">
            <span className="mr-4 font-sans text-[10.5pt] font-semibold text-[#001542] shrink-0">
              Nama Santri:
            </span>
            <div className="flex-1 border-b-2 border-dotted border-[#001542] px-2 font-bold uppercase text-[#001542] font-sans text-[12pt]">
              {data.namaLengkap}
            </div>
          </div>

          <p>
            Dengan ini menyatakan berkomitmen penuh untuk mendukung program pendidikan di{" "}
            <strong className="text-[#001542]">{brandName}</strong> dan bersedia mematuhi
            ketentuan sebagai berikut:
          </p>

          <ol className="list-decimal pl-7 space-y-[3.5mm]">
            <li>
              Mendukung penuh kedisiplinan santri dalam kehadiran, kebersihan, dan kesiapan
              mengikuti kegiatan pembelajaran di area masjid yang ditentukan.
            </li>
            <li>
              Memastikan santri menjaga adab, kesopanan, dan kehormatan masjid sebagai tempat
              ibadah selama beraktivitas di lingkungan {brandName}.
            </li>
            <li>
              Mengikuti aturan operasional, jadwal, dan keputusan manajemen {brandName} yang
              berlaku demi kelancaran proses belajar-mengajar.
            </li>
            <li>
              Berpartisipasi aktif dalam komunikasi perkembangan belajar santri dengan
              pengajar/pengurus {brandName}.
            </li>
            <li>
              Bertanggung jawab secara moral dan mendukung terciptanya lingkungan belajar yang
              kondusif, bersih, dan harmonis bagi seluruh santri dan warga sekitar.
            </li>
          </ol>

          <p className="pt-[3mm]">
            Demikian pakta integritas ini saya buat dengan sadar, tanpa paksaan, dan penuh
            tanggung jawab.
          </p>
        </div>
      </div>

      {/* Signatures + Footer pinned to bottom of A4 */}
      <div className="mt-[8mm]">
        <div className="grid grid-cols-2 gap-8 items-end text-[11pt] mb-[10mm]">
          <div className="text-center flex flex-col items-center">
            <p className="font-bold text-[#001542] mb-[26mm]">
              Pengurus {brandName}
            </p>
            <p className="font-bold underline text-[#001542]">(Ayi Mardiansyah)</p>
          </div>
          <div className="text-center flex flex-col items-center">
            <p className="mb-1">Garut, {formattedDate}</p>
            <p className="font-bold text-[#001542] mb-[3mm]">Orang Tua / Wali Santri</p>
            <div className="border border-dashed border-[#0284c7] bg-[#f8fbff] w-[18mm] h-[21mm] text-[7.5pt] text-slate-400 flex items-center justify-center mb-[2mm]">
              Materai
              <br />
              10.000
            </div>
            <p className="font-bold text-[#001542]">
              ( {data.namaIbu || data.namaAyah || "................................"} )
            </p>
          </div>
        </div>

        <div className="pt-[2mm] border-t border-[#cbd5e1] flex items-center justify-between text-[7.5pt] text-slate-500 font-sans">
          <span>{brandName} — Pakta Integritas &amp; Tata Tertib</span>
          <span>Garut, {formattedDate}</span>
        </div>
      </div>
    </section>
  );
}
