import { formatDateID } from "@/lib/date";
import {
  calculateAgeYears,
  getDisplayBrandName,
  getShortInvoiceNo,
  type PendaftarPrintData,
  type ProfilPrintData,
} from "./print-types";

export function FormulirSheet({
  data,
  profil,
  isLast = true,
}: {
  data: PendaftarPrintData;
  profil?: ProfilPrintData | null;
  isLast?: boolean;
}) {
  const brandName = getDisplayBrandName(profil);
  const rows: Array<{ label: string; value: string; tall?: boolean }> = [
    { label: "No. Tanggapan", value: getShortInvoiceNo(data.id) },
    { label: "Nama Lengkap", value: data.namaLengkap },
    { label: "Tempat Lahir", value: data.tempatLahir || "-" },
    { label: "Tanggal Lahir", value: formatDateID(data.tanggalLahir) },
    { label: "Usia", value: `${calculateAgeYears(data.tanggalLahir)} tahun` },
    { label: "Kelas", value: data.kelasSekolah || "-" },
    { label: "Jenis Kelamin", value: data.jenisKelamin || "-" },
    { label: "Alamat Lengkap", value: data.alamatLengkap || "-" },
    { label: "Alamat Domisili", value: data.isAlamatDomisiliSama ? "-" : data.alamatDomisili || "-" },
    {
      label: "Jenjang",
      value: (data.jenjangSekolah === "Lainnya" ? data.jenjangSekolahLainnya : data.jenjangSekolah) || "-",
    },
    { label: "Nama Sekolah", value: data.namaSekolah || "-" },
    { label: "Kegiatan Lain", value: data.ikutLes ? "Sedang Ikut Bimbel/Les" : "-" },
    {
      label: "Hari / Jam Bimbel",
      value: data.ikutLes
        ? [data.hariLes, data.jamLesMulai && data.jamLesSelesai ? `${data.jamLesMulai} - ${data.jamLesSelesai}` : ""]
            .filter(Boolean)
            .join(" | ") || "-"
        : "-",
    },
    { label: "No. WhatsApp", value: data.kontakOrtu || "-" },
    { label: "Nama Ibu", value: data.namaIbu || "-" },
    {
      label: "Pekerjaan Ibu",
      value: (data.pekerjaanIbu === "Lainnya" ? data.pekerjaanIbuLainnya : data.pekerjaanIbu) || "-",
    },
    { label: "Instansi Ibu", value: data.instansiIbu || "-" },
    { label: "Nama Ayah", value: data.namaAyah || "-" },
    {
      label: "Pekerjaan Ayah",
      value: (data.pekerjaanAyah === "Lainnya" ? data.pekerjaanAyahLainnya : data.pekerjaanAyah) || "-",
    },
    { label: "Instansi Ayah", value: data.instansiAyah || "-" },
    { label: "Nama Wali", value: "-" },
    { label: "Sudah Mengaji", value: data.sudahMengaji ? "Sudah" : "Belum" },
    { label: "Metode Mengaji", value: data.sudahMengaji ? data.bukuMengaji || "-" : "-" },
    { label: "Capaian Mengaji", value: data.sudahMengaji ? data.capaianMengaji || "-" : "-" },
    { label: "Sudah Menghafal", value: data.sudahMenghafal ? "Sudah" : "Belum" },
    { label: "Capaian Hafalan", value: data.sudahMenghafal ? data.capaianHafalan || "-" : "-" },
    { label: "Sumber Informasi", value: data.sumberInfo || "-" },
    { label: "Nilai Form", value: "-" },
    { label: "CATATAN", value: "", tall: true },
  ];

  return (
    <section
      className="a4-sheet bg-white text-[#001542]"
      style={{
        pageBreakAfter: isLast ? "auto" : "always",
        breakAfter: isLast ? "auto" : "page",
      }}
    >
      {/* Accent Top Bar Mujaddid */}
      <div className="h-[3mm] w-full bg-[#001542] flex mb-[3mm] shrink-0">
        <div className="w-[38%] h-full bg-[#0284c7]" />
        <div className="w-[10%] h-full bg-[#38bdf8]" />
      </div>

      {/* Kop Surat Mujaddid */}
      <div className="flex items-center gap-4 pb-[2.5mm] mb-[2.5mm] border-b-2 border-[#001542] shrink-0">
        <div className="w-[15mm] h-[15mm] shrink-0 flex items-center justify-center rounded-lg overflow-hidden">
          {profil?.urlLogo ? (
            <img src={profil.urlLogo} alt="Logo Mujaddid" className="w-full h-full object-contain" />
          ) : (
            <div className="w-full h-full rounded-full border-2 border-[#0284c7] flex items-center justify-center text-[7px] font-bold text-[#001542] text-center leading-tight">
              RUMAH QUR&apos;AN
              <br />
              MUJADDID
            </div>
          )}
        </div>
        <div className="flex-1 text-center leading-tight">
          <h1 className="text-[15pt] font-extrabold tracking-wide text-[#001542] uppercase">
            {brandName}
          </h1>
          <p className="text-[8pt] text-slate-600 mt-0.5">
            Jln. Pembangunan Kp. Karang Mulya RT 03/01 Ds. Sukajaya, Kec. Tarogong Kidul, Kab. Garut 44151
          </p>
          <p className="text-[8pt] font-semibold text-[#0284c7] mt-0.5">
            WhatsApp: 0813-9494-0401 &nbsp;|&nbsp; Instagram: @rumahquranmujaddid
          </p>
        </div>
        <div className="w-[18mm] shrink-0 text-right">
          <div className="text-[6.5pt] uppercase tracking-wider text-slate-400 font-semibold">No. Reg</div>
          <div className="text-[9.5pt] font-extrabold font-mono text-[#001542]">
            {getShortInvoiceNo(data.id)}
          </div>
        </div>
      </div>

      {/* Judul Formulir */}
      <div className="text-center mb-[2.5mm] shrink-0">
        <span className="inline-block bg-[#001542] text-white text-[9.5pt] font-bold tracking-wider px-5 py-1 rounded-sm uppercase">
          Formulir Pendaftaran Santri Baru
        </span>
      </div>

      {/* Tabel Data — mengisi tepat sisa tinggi A4 */}
      <div className="flex-1 min-h-0 flex flex-col">
        <table className="w-full h-full border-collapse text-[8.8pt] leading-[1.18] font-sans">
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className={row.tall ? "h-[18mm]" : ""}>
                <th
                  className="w-[34%] border border-[#94a3b8] bg-[#eef4fb] text-[#001542] font-bold text-left px-2.5 py-[1mm]"
                  style={{ verticalAlign: row.tall ? "top" : "middle" }}
                >
                  {row.label}
                </th>
                <td
                  className="border border-[#94a3b8] text-slate-900 px-2.5 py-[1mm]"
                  style={{ verticalAlign: row.tall ? "top" : "middle" }}
                >
                  {row.label === "Nama Lengkap" || row.label === "No. Tanggapan" ? (
                    <span className="font-bold">{row.value}</span>
                  ) : (
                    row.value
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer tipis */}
      <div className="mt-[2.5mm] pt-[1.5mm] border-t border-slate-300 flex items-center justify-between text-[7.5pt] text-slate-500 shrink-0">
        <span>{brandName} — Dokumen Resmi PSB</span>
        <span>Calon Santri: <strong className="text-[#001542]">{data.namaLengkap}</strong></span>
      </div>
    </section>
  );
}
