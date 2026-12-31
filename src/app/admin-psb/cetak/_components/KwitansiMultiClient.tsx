"use client";

import { useState } from "react";
import { Plus, Trash2, Printer } from "lucide-react";
import {
  getDisplayBrandName,
  getFormattedLongDateWib,
  getShortInvoiceNo,
  type ProfilPrintData,
} from "./print-types";

export interface KwitansiCandidate {
  id: string;
  namaLengkap: string;
  noKwitansi?: string;
  subtitle?: string;
  idHalaqoh?: string | null;
  defaultCatatan?: string;
}

export interface HalaqohOption {
  id: string;
  namaHalaqoh: string;
}

interface KwitansiRow {
  uid: string;
  noKwitansi: string;
  nama: string;
  sejumlah: string;
  keperluan: string;
  catatan: string;
  total: string;
  tanggal: string;
  petugas: string;
}

function makeRow(
  candidate: KwitansiCandidate | undefined,
  defaults: {
    date: string;
    sejumlah: string;
    keperluan: string;
    total: string;
  }
): KwitansiRow {
  return {
    uid: `${candidate?.id || "manual"}-${Math.random().toString(36).slice(2, 8)}`,
    noKwitansi: candidate
      ? candidate.noKwitansi || getShortInvoiceNo(candidate.id)
      : "-",
    nama: candidate?.namaLengkap || "",
    sejumlah: defaults.sejumlah,
    keperluan: defaults.keperluan,
    catatan: candidate?.defaultCatatan || "",
    total: defaults.total,
    tanggal: defaults.date,
    petugas: "",
  };
}

function formatRupiahInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  return Number(digits).toLocaleString("id-ID");
}

function chunkIntoThree<T>(arr: T[]): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += 3) {
    chunks.push(arr.slice(i, i + 3));
  }
  return chunks;
}

export function KwitansiMultiClient({
  initialSelected,
  allCandidates,
  profil,
  modeTitle = "Preview Kwitansi — Nuansa Mujaddid",
  candidateLabel = "calon santri dari data PSB",
  defaultKeperluan = "Pendaftaran Santri Baru 2026-2027",
  defaultTotal = "300.000",
  defaultSejumlah = "Tiga ratus ribu rupiah",
  halaqohOptions,
}: {
  initialSelected: KwitansiCandidate[];
  allCandidates: KwitansiCandidate[];
  profil?: ProfilPrintData | null;
  modeTitle?: string;
  candidateLabel?: string;
  defaultKeperluan?: string;
  defaultTotal?: string;
  defaultSejumlah?: string;
  halaqohOptions?: HalaqohOption[];
}) {
  const defaultDate = getFormattedLongDateWib();
  const brandName = getDisplayBrandName(profil);

  const [bulkPetugas, setBulkPetugas] = useState("");
  const [bulkKeperluan, setBulkKeperluan] = useState(defaultKeperluan);
  const [bulkTotal, setBulkTotal] = useState(defaultTotal);
  const [bulkSejumlah, setBulkSejumlah] = useState(defaultSejumlah);
  const [filterHalaqohId, setFilterHalaqohId] = useState("");

  const currentDefaults = () => ({
    date: defaultDate,
    sejumlah: bulkSejumlah,
    keperluan: bulkKeperluan,
    total: bulkTotal,
  });

  const [rows, setRows] = useState<KwitansiRow[]>(() =>
    initialSelected.length > 0
      ? initialSelected.map((c) =>
          makeRow(c, {
            date: defaultDate,
            sejumlah: defaultSejumlah,
            keperluan: defaultKeperluan,
            total: defaultTotal,
          })
        )
      : [
          makeRow(undefined, {
            date: defaultDate,
            sejumlah: defaultSejumlah,
            keperluan: defaultKeperluan,
            total: defaultTotal,
          }),
        ]
  );
  const [selectedCandidateId, setSelectedCandidateId] = useState("");

  const updateRow = (uid: string, patch: Partial<KwitansiRow>) => {
    setRows((prev) => prev.map((r) => (r.uid === uid ? { ...r, ...patch } : r)));
  };

  const removeRow = (uid: string) => {
    setRows((prev) => prev.filter((r) => r.uid !== uid));
  };

  const addCandidateRow = () => {
    if (!selectedCandidateId) return;
    const found = allCandidates.find((c) => c.id === selectedCandidateId);
    if (!found) return;
    setRows((prev) => [
      ...prev,
      { ...makeRow(found, currentDefaults()), petugas: bulkPetugas.trim() },
    ]);
    setSelectedCandidateId("");
  };

  const loadCandidatesByHalaqoh = (halaqohId: string) => {
    setFilterHalaqohId(halaqohId);
    const list = halaqohId
      ? allCandidates.filter((c) => c.idHalaqoh === halaqohId)
      : allCandidates;
    const defaults = currentDefaults();
    setRows(
      list.map((c) => ({
        ...makeRow(c, defaults),
        petugas: bulkPetugas.trim(),
      }))
    );
  };

  const applyBulkDefaults = () => {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        ...(bulkPetugas.trim() ? { petugas: bulkPetugas.trim() } : {}),
        ...(bulkKeperluan.trim() ? { keperluan: bulkKeperluan.trim() } : {}),
        ...(bulkTotal.trim() ? { total: bulkTotal.trim() } : {}),
        ...(bulkSejumlah.trim() ? { sejumlah: bulkSejumlah.trim() } : {}),
      }))
    );
  };

  const pages = chunkIntoThree(rows);

  return (
    <div className="min-h-screen print:min-h-0 bg-slate-100 print:bg-white py-6 print:py-0">
      <style
        dangerouslySetInnerHTML={{
          __html: `
          @media print {
            html, body {
              width: 210mm;
              margin: 0 !important;
              padding: 0 !important;
              background: white !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            @page {
              size: A4 portrait;
              margin: 0;
            }
            .kwitansi-page {
              width: 210mm !important;
              height: 297mm !important;
              margin: 0 !important;
              overflow: hidden !important;
              box-shadow: none !important;
              border: none !important;
              page-break-after: always;
              break-after: page;
              page-break-inside: avoid;
              break-inside: avoid;
            }
            .kwitansi-page:last-child {
              page-break-after: auto;
              break-after: auto;
            }
            .kwitansi-card {
              width: 210mm !important;
              height: 99mm !important;
              box-sizing: border-box !important;
              overflow: hidden !important;
            }
            input, textarea {
              border-color: #001542 !important;
              background: transparent !important;
              resize: none !important;
            }
            input::placeholder, textarea::placeholder {
              color: transparent !important;
            }
          }
          @media screen {
            .kwitansi-page {
              width: 210mm;
              min-height: 99mm;
              margin: 0 auto 24px auto;
              background: white;
              box-shadow: 0 12px 30px rgba(0, 21, 66, 0.12);
            }
            .kwitansi-card {
              width: 210mm;
              height: 99mm;
              box-sizing: border-box;
              overflow: hidden;
            }
          }
        `,
        }}
      />

      {/* Toolbar Kontrol (Tidak Ikut Tercetak) */}
      <div className="print:hidden max-w-[210mm] mx-auto mb-6 bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-[#001542]">
              {modeTitle}
            </h1>
            <p className="text-xs text-slate-500">
              Ukuran presisi <strong>21 cm × 9,9 cm</strong> (1/3 A4 Portrait) — otomatis{" "}
              <strong>3 kwitansi per 1 lembar A4</strong>. Saat ini: <strong>{rows.length}</strong>{" "}
              kwitansi ({pages.length} lembar A4).
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={rows.length === 0}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#001542] hover:bg-[#0c2a6e] text-white rounded-xl font-bold text-sm shadow-md transition-colors disabled:opacity-50 shrink-0"
          >
            <Printer className="w-4 h-4" />
            Print Kwitansi ({rows.length})
          </button>
        </div>

        {/* Filter Halaqah & Muat Cepat (Khusus Mode Santri Aktif) */}
        {halaqohOptions && halaqohOptions.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-2 pt-3 border-t border-slate-100">
            <select
              value={filterHalaqohId}
              onChange={(e) => loadCandidatesByHalaqoh(e.target.value)}
              className="flex-1 h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0284c7]"
            >
              <option value="">Tampilkan Semua Santri Aktif ({allCandidates.length})</option>
              {halaqohOptions.map((h) => {
                const count = allCandidates.filter((c) => c.idHalaqoh === h.id).length;
                return (
                  <option key={h.id} value={h.id}>
                    {h.namaHalaqoh} ({count} santri)
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() => loadCandidatesByHalaqoh("")}
              className="px-3.5 h-9 bg-[#e0f2fe] hover:bg-[#bae6fd] text-[#001542] rounded-lg text-xs font-semibold shrink-0"
            >
              Muat Semua ({allCandidates.length})
            </button>
            <button
              type="button"
              onClick={() => setRows([])}
              className="px-3.5 h-9 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold shrink-0"
            >
              Kosongkan
            </button>
          </div>
        )}

        {/* Tambah Calon Santri / Santri */}
        <div className="flex flex-col sm:flex-row gap-2 pt-3 border-t border-slate-100">
          <select
            value={selectedCandidateId}
            onChange={(e) => setSelectedCandidateId(e.target.value)}
            className="flex-1 h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0284c7]"
          >
            <option value="">+ Pilih {candidateLabel}...</option>
            {allCandidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.namaLengkap} ({c.subtitle || c.noKwitansi || getShortInvoiceNo(c.id)})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={addCandidateRow}
            disabled={!selectedCandidateId}
            className="inline-flex items-center justify-center gap-1.5 px-4 h-9 bg-[#0284c7] hover:bg-[#0369a1] text-white rounded-lg text-sm font-semibold disabled:opacity-40 shrink-0"
          >
            <Plus className="w-4 h-4" /> Tambah ke Lembar
          </button>
        </div>

        {/* Isi Cepat Massal (Opsional) */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-100">
          <input
            type="text"
            value={bulkTotal}
            onChange={(e) => setBulkTotal(formatRupiahInput(e.target.value))}
            placeholder="Nominal (300.000)"
            className="h-8 px-2.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-[#0284c7]"
          />
          <input
            type="text"
            value={bulkSejumlah}
            onChange={(e) => setBulkSejumlah(e.target.value)}
            placeholder="Terbilang..."
            className="h-8 px-2.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-[#0284c7]"
          />
          <input
            type="text"
            value={bulkKeperluan}
            onChange={(e) => setBulkKeperluan(e.target.value)}
            placeholder="Keperluan..."
            className="h-8 px-2.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-[#0284c7]"
          />
          <input
            type="text"
            value={bulkPetugas}
            onChange={(e) => setBulkPetugas(e.target.value)}
            placeholder="Nama Petugas..."
            className="h-8 px-2.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-[#0284c7]"
          />
          <button
            type="button"
            onClick={applyBulkDefaults}
            className="h-8 px-3 text-xs font-semibold rounded-lg bg-[#e0f2fe] text-[#001542] hover:bg-[#bae6fd] transition-colors"
          >
            Terapkan Semua
          </button>
        </div>
      </div>

      {/* Lembar A4 — Maksimal 3 Kwitansi per Halaman */}
      {pages.length === 0 ? (
        <div className="print:hidden max-w-[210mm] mx-auto bg-white rounded-xl p-10 text-center text-slate-500 border border-dashed border-slate-300">
          Belum ada kwitansi yang dipilih. Pilih calon santri di atas.
        </div>
      ) : (
        pages.map((pageRows, pageIdx) => (
          <div key={pageIdx} className="kwitansi-page flex flex-col">
            {pageRows.map((row, rowIdx) => {
              const showCutLine = rowIdx < pageRows.length - 1;
              return (
                <div
                  key={row.uid}
                  className={`kwitansi-card relative bg-[#f0f6fc] text-[#001542] ${
                    showCutLine ? "border-b border-dashed border-slate-400" : ""
                  }`}
                >
                  {/* Top Accent Bar Mujaddid */}
                  <div className="absolute top-0 left-0 right-0 h-[2.5mm] bg-[#001542] flex">
                    <div className="w-[36%] h-full bg-[#0284c7]" />
                    <div className="w-[8%] h-full bg-[#38bdf8]" />
                  </div>

                  {/* Delete row button (screen only) */}
                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRow(row.uid)}
                      title="Hapus kwitansi ini"
                      className="print:hidden absolute top-[4mm] right-[4mm] z-10 p-1.5 rounded-md bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <div className="w-full h-full pt-[5.5mm] pb-[4.5mm] px-[7mm] flex gap-[6mm]">
                    {/* Kolom Kiri: Judul, Brand, Logo, Alamat */}
                    <div className="w-[62mm] shrink-0 flex flex-col justify-between pr-[3mm] border-r border-[#cbd5e1]">
                      <div>
                        <h2 className="text-[18pt] font-black text-[#001542] leading-[1.08] tracking-tight uppercase">
                          TANDA TERIMA
                          <br />
                          <span className="text-[#0284c7]">PEMBAYARAN</span>
                        </h2>
                        <p
                          className="text-[13pt] italic text-[#001542] mt-[2mm] font-semibold"
                          style={{ fontFamily: "'Dancing Script', Georgia, serif" }}
                        >
                          {brandName}
                        </p>
                      </div>

                      <div className="flex items-center gap-[2.5mm]">
                        <div className="w-[15mm] h-[15mm] shrink-0 flex items-center justify-center rounded-md overflow-hidden bg-white border border-[#cbd5e1] p-0.5">
                          {profil?.urlLogo ? (
                            <img
                              src={profil.urlLogo}
                              alt="Logo Mujaddid"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <div className="text-[6.5px] font-bold text-[#001542] text-center leading-tight">
                              RUMAH QUR&apos;AN
                              <br />
                              MUJADDID
                            </div>
                          )}
                        </div>
                        <div className="text-[7.2pt] text-[#1e3a5f] leading-[1.32]">
                          Jl. Pembangunan No.10
                          <br />
                          Sukajaya-Tarogong Kidul 44151
                          <br />
                          <span className="font-bold text-[#001542]">WA: 0813-9494-0401</span>
                        </div>
                      </div>
                    </div>

                    {/* Kolom Kanan: Form Detail Kwitansi */}
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="space-y-[1.8mm]">
                        <div className="flex items-center text-[8.5pt] font-bold text-[#001542] pr-7">
                          <span className="mr-1.5">No.</span>
                          <input
                            type="text"
                            value={row.noKwitansi}
                            onChange={(e) => updateRow(row.uid, { noKwitansi: e.target.value })}
                            className="border-b border-dotted border-[#001542] bg-transparent w-[36mm] font-mono font-bold px-1 focus:outline-none text-[8.5pt]"
                          />
                        </div>

                        <div className="flex items-center text-[8.5pt]">
                          <span className="w-[30mm] font-semibold text-[#1e3a5f] shrink-0">
                            Telah diterima dari
                          </span>
                          <span className="mr-1.5 text-[#1e3a5f]">:</span>
                          <input
                            type="text"
                            value={row.nama}
                            onChange={(e) => updateRow(row.uid, { nama: e.target.value })}
                            placeholder="Nama calon santri"
                            className="flex-1 min-w-0 border-b border-dotted border-[#001542] bg-transparent px-1 font-bold text-[#001542] focus:outline-none text-[9pt]"
                          />
                        </div>

                        <div className="flex items-center text-[8.5pt]">
                          <span className="w-[30mm] font-semibold text-[#1e3a5f] shrink-0">
                            Sejumlah
                          </span>
                          <span className="mr-1.5 text-[#1e3a5f]">:</span>
                          <input
                            type="text"
                            value={row.sejumlah}
                            onChange={(e) => updateRow(row.uid, { sejumlah: e.target.value })}
                            placeholder="Tiga ratus ribu rupiah"
                            className="flex-1 min-w-0 border-b border-dotted border-[#001542] bg-transparent px-1 italic font-semibold text-[#001542] focus:outline-none text-[8.5pt]"
                          />
                        </div>

                        <div className="flex items-center text-[8.5pt]">
                          <span className="w-[30mm] font-semibold text-[#1e3a5f] shrink-0">
                            Untuk Keperluan
                          </span>
                          <span className="mr-1.5 text-[#1e3a5f]">:</span>
                          <input
                            type="text"
                            value={row.keperluan}
                            onChange={(e) => updateRow(row.uid, { keperluan: e.target.value })}
                            className="flex-1 min-w-0 border-b border-dotted border-[#001542] bg-transparent px-1 text-[#001542] focus:outline-none text-[8.5pt]"
                          />
                        </div>

                        <div className="flex items-start text-[8.5pt]">
                          <span className="w-[30mm] font-semibold text-[#1e3a5f] shrink-0 mt-0.5">
                            Catatan
                          </span>
                          <span className="mr-1.5 text-[#1e3a5f] mt-0.5">:</span>
                          <input
                            type="text"
                            value={row.catatan}
                            onChange={(e) => updateRow(row.uid, { catatan: e.target.value })}
                            placeholder="Opsional..."
                            className="flex-1 min-w-0 border-b border-dotted border-[#64748b] bg-transparent px-1 text-slate-700 focus:outline-none text-[8pt]"
                          />
                        </div>
                      </div>

                      {/* Bagian Total & Tanda Tangan */}
                      <div className="border-t-2 border-[#001542] pt-[2mm] flex items-end justify-between gap-4">
                        <div className="bg-white border-2 border-[#001542] rounded-md px-3 py-1.5 flex items-center gap-2 shrink-0">
                          <span className="text-[8.5pt] font-extrabold text-[#0284c7] tracking-wide">
                            TOTAL
                          </span>
                          <span className="text-[11pt] font-black text-[#001542]">Rp</span>
                          <input
                            type="text"
                            value={row.total}
                            onChange={(e) =>
                              updateRow(row.uid, { total: formatRupiahInput(e.target.value) })
                            }
                            placeholder="Contoh: 150.000"
                            className="w-[26mm] bg-transparent font-black text-[12pt] text-[#001542] focus:outline-none"
                          />
                        </div>

                        <div className="text-center flex flex-col items-center">
                          <div className="flex items-center text-[7.8pt] text-[#1e3a5f] mb-[8mm]">
                            <span>Garut,</span>
                            <input
                              type="text"
                              value={row.tanggal}
                              onChange={(e) => updateRow(row.uid, { tanggal: e.target.value })}
                              className="border-b border-dotted border-[#001542] bg-transparent w-[30mm] px-1 ml-1 text-center font-medium text-[#001542] focus:outline-none text-[7.8pt]"
                            />
                          </div>
                          <input
                            type="text"
                            value={row.petugas}
                            onChange={(e) => updateRow(row.uid, { petugas: e.target.value })}
                            placeholder="Nama Petugas"
                            className="border-b border-dotted border-[#001542] bg-transparent w-[38mm] px-1 text-center font-bold text-[#001542] focus:outline-none text-[8pt]"
                          />
                          <div className="text-[7pt] text-[#0284c7] font-semibold mt-0.5">
                            Petugas Penerima
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))
      )}
    </div>
  );
}
