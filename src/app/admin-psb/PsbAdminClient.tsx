"use client";

import { useState } from "react";
import { X, Printer, Receipt } from "lucide-react";
import { showConfirm } from "@/lib/sweetalert";
import { terimaPendaftar, tolakPendaftar, markAsRead, deletePendaftar, resetPendaftar } from "./actions";
import { formatDateID } from "@/lib/date";
import { DataTable } from "@/components/ui/data-table/data-table";
import { getPsbColumns } from "./columns";

export function PsbAdminClient({ initialData }: { initialData: any[] }) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedPendaftar, setSelectedPendaftar] = useState<any>(null);
  const [rowSelection, setRowSelection] = useState<Record<string, boolean>>({});

  const selectedIds = Object.keys(rowSelection).filter((k) => rowSelection[k]);
  const idsQuery = encodeURIComponent(selectedIds.join(","));

  const handleTerima = async (id: string) => {
    const confirmed = await showConfirm("Terima pendaftar ini sebagai santri aktif?", "", "Ya, Terima", false);
    if (!confirmed) return;
    setIsProcessing(true);
    await terimaPendaftar(id);
    setIsProcessing(false);
    setSelectedPendaftar(null);
  };

  const handleTolak = async (id: string) => {
    const confirmed = await showConfirm("Tolak pendaftar ini?", "", "Ya, Tolak");
    if (!confirmed) return;
    setIsProcessing(true);
    await tolakPendaftar(id);
    setIsProcessing(false);
    setSelectedPendaftar(null);
  };

  const handleDetail = async (p: any) => {
    setSelectedPendaftar(p);
    if (!p.isRead) {
      await markAsRead(p.id);
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.length === 0) return;
    const confirmed = await showConfirm(`Hapus ${selectedIds.length} data terpilih?`, "Data tidak dapat dikembalikan.", "Ya, Hapus", false);
    if (!confirmed) return;
    setIsProcessing(true);
    await deletePendaftar(selectedIds);
    setRowSelection({});
    setIsProcessing(false);
  };

  const handleReset = async () => {
    const confirmed = await showConfirm("Reset semua data PSB?", "Semua data pendaftar akan dihapus secara permanen.", "Ya, Reset Semua", false);
    if (!confirmed) return;
    setIsProcessing(true);
    await resetPendaftar();
    setRowSelection({});
    setIsProcessing(false);
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Daftar Calon Santri (PSB)</h2>
          <p className="text-slate-500 text-sm mt-1">
            Review dan setujui pendaftar masuk ke database utama. Centang beberapa nama untuk cetak massal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={selectedIds.length > 0 ? `/admin-psb/cetak/kwitansi?ids=${idsQuery}` : "/admin-psb/cetak/kwitansi"}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#e0f2fe] text-[#001542] border border-[#bae6fd] rounded-lg hover:bg-[#bae6fd] font-semibold text-sm transition-colors"
          >
            <Receipt className="w-4 h-4 text-[#0284c7]" />
            {selectedIds.length > 0
              ? `Cetak Kwitansi (${selectedIds.length})`
              : "Cetak Kwitansi Multi-Nama"}
          </a>
          <button
            onClick={handleReset}
            disabled={isProcessing || initialData.length === 0}
            className="px-4 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 font-semibold text-sm disabled:opacity-50"
          >
            Reset Data
          </button>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#f0f6fc] border border-[#bae6fd]">
          <div className="text-sm font-semibold text-[#001542]">
            {selectedIds.length} calon santri dipilih
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/admin-psb/cetak/formulir?ids=${idsQuery}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#001542] text-white rounded-lg hover:bg-[#0c2a6e] font-semibold text-xs transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Formulir ({selectedIds.length})
            </a>
            <a
              href={`/admin-psb/cetak/kwitansi?ids=${idsQuery}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0284c7] text-white rounded-lg hover:bg-[#0369a1] font-semibold text-xs transition-colors"
            >
              <Receipt className="w-3.5 h-3.5" />
              Cetak Kwitansi ({selectedIds.length})
            </a>
            <a
              href={`/admin-psb/cetak/pakta?ids=${idsQuery}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white text-[#001542] border border-[#001542]/25 rounded-lg hover:bg-slate-50 font-semibold text-xs transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Pakta ({selectedIds.length})
            </a>
            <button
              onClick={handleDeleteSelected}
              disabled={isProcessing}
              className="px-3.5 py-2 bg-rose-100 text-rose-700 rounded-lg hover:bg-rose-200 font-semibold text-xs disabled:opacity-50"
            >
              Hapus Terpilih ({selectedIds.length})
            </button>
          </div>
        </div>
      )}

      <DataTable
        columns={getPsbColumns({ handleDetail })}
        data={initialData}
        searchKey="namaLengkap"
        getRowId={(row) => row.id}
        rowSelection={rowSelection}
        onRowSelectionChange={setRowSelection}
      />

      {/* Modal Detail */}
      {selectedPendaftar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="text-xl font-bold text-slate-800">Detail Pendaftar</h3>
              <button onClick={() => setSelectedPendaftar(null)} className="p-2 hover:bg-slate-200 rounded-full text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {/* Identitas Santri */}
              <div>
                <h4 className="font-bold text-[#001542] border-b border-[#bae6fd] pb-2 mb-3">A. Identitas Calon Santri</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div><span className="text-slate-500 block">Nama Lengkap:</span> <span className="font-semibold">{selectedPendaftar.namaLengkap}</span></div>
                  <div><span className="text-slate-500 block">Tempat, Tgl Lahir:</span> <span className="font-semibold">{selectedPendaftar.tempatLahir}, {formatDateID(selectedPendaftar.tanggalLahir)}</span></div>
                  <div><span className="text-slate-500 block">Jenis Kelamin:</span> <span className="font-semibold">{selectedPendaftar.jenisKelamin}</span></div>
                  <div><span className="text-slate-500 block">Alamat Lengkap:</span> <span className="font-semibold">{selectedPendaftar.alamatLengkap}</span></div>
                  <div><span className="text-slate-500 block">Alamat Domisili:</span> <span className="font-semibold">{selectedPendaftar.isAlamatDomisiliSama ? '(Sama dengan KTP)' : selectedPendaftar.alamatDomisili}</span></div>
                </div>
              </div>

              {/* Pendidikan */}
              <div>
                <h4 className="font-bold text-[#001542] border-b border-[#bae6fd] pb-2 mb-3">B. Pendidikan &amp; Kegiatan</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div><span className="text-slate-500 block">Sekolah:</span> <span className="font-semibold">{selectedPendaftar.jenjangSekolah === 'Lainnya' ? selectedPendaftar.jenjangSekolahLainnya : selectedPendaftar.jenjangSekolah} - {selectedPendaftar.namaSekolah} (Kelas {selectedPendaftar.kelasSekolah})</span></div>
                  <div><span className="text-slate-500 block">Kegiatan Les:</span> <span className="font-semibold">{selectedPendaftar.ikutLes ? `Ya (${selectedPendaftar.hariLes} | ${selectedPendaftar.jamLesMulai} - ${selectedPendaftar.jamLesSelesai})` : 'Tidak'}</span></div>
                </div>
              </div>

              {/* Identitas Ortu */}
              <div>
                <h4 className="font-bold text-[#001542] border-b border-[#bae6fd] pb-2 mb-3">C. Identitas Orang Tua</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div><span className="text-slate-500 block">Nama Ayah:</span> <span className="font-semibold">{selectedPendaftar.namaAyah}</span></div>
                  <div><span className="text-slate-500 block">Pekerjaan Ayah:</span> <span className="font-semibold">{selectedPendaftar.pekerjaanAyah === 'Lainnya' ? selectedPendaftar.pekerjaanAyahLainnya : selectedPendaftar.pekerjaanAyah} {selectedPendaftar.instansiAyah ? `(${selectedPendaftar.instansiAyah})` : ''}</span></div>
                  <div><span className="text-slate-500 block">Nama Ibu:</span> <span className="font-semibold">{selectedPendaftar.namaIbu}</span></div>
                  <div><span className="text-slate-500 block">Pekerjaan Ibu:</span> <span className="font-semibold">{selectedPendaftar.pekerjaanIbu === 'Lainnya' ? selectedPendaftar.pekerjaanIbuLainnya : selectedPendaftar.pekerjaanIbu} {selectedPendaftar.instansiIbu ? `(${selectedPendaftar.instansiIbu})` : ''}</span></div>
                  <div className="md:col-span-2">
                    <span className="text-slate-500 block">Kontak (WhatsApp):</span>
                    <span className="font-bold text-[#0284c7] text-base">{selectedPendaftar.kontakOrtu}</span>
                  </div>
                </div>
              </div>

              {/* Capaian */}
              <div>
                <h4 className="font-bold text-[#001542] border-b border-[#bae6fd] pb-2 mb-3">D. Capaian</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div><span className="text-slate-500 block">Capaian Mengaji:</span> <span className="font-semibold">{selectedPendaftar.sudahMengaji ? `${selectedPendaftar.bukuMengaji} - ${selectedPendaftar.capaianMengaji}` : 'Belum'}</span></div>
                  <div><span className="text-slate-500 block">Capaian Hafalan:</span> <span className="font-semibold">{selectedPendaftar.sudahMenghafal ? selectedPendaftar.capaianHafalan : 'Belum'}</span></div>
                </div>
              </div>

              {/* Info */}
              <div>
                <h4 className="font-bold text-[#001542] border-b border-[#bae6fd] pb-2 mb-3">E. Sumber Informasi</h4>
                <div className="text-sm">
                  <span className="font-semibold">{selectedPendaftar.sumberInfo}</span>
                </div>
              </div>

            </div>
            <div className="p-6 border-t border-slate-100 bg-slate-50 flex flex-col md:flex-row justify-between items-center gap-4">
              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                <a
                  href={`/admin-psb/cetak/formulir/${selectedPendaftar.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 bg-[#001542] text-white hover:bg-[#0c2a6e] rounded-lg text-sm font-semibold transition-colors flex-1 md:flex-none text-center"
                >
                  Cetak Formulir
                </a>
                <a
                  href={`/admin-psb/cetak/kwitansi/${selectedPendaftar.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 bg-[#0284c7] text-white hover:bg-[#0369a1] rounded-lg text-sm font-semibold transition-colors flex-1 md:flex-none text-center"
                >
                  Cetak Kwitansi
                </a>
                <a
                  href={`/admin-psb/cetak/pakta/${selectedPendaftar.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 bg-[#e0f2fe] text-[#001542] hover:bg-[#bae6fd] rounded-lg text-sm font-semibold transition-colors flex-1 md:flex-none text-center"
                >
                  Cetak Pakta
                </a>
              </div>
              <div className="flex gap-3 w-full md:w-auto justify-end">
                {selectedPendaftar.status === 'menunggu' && (
                  <>
                    <button
                      onClick={() => handleTolak(selectedPendaftar.id)}
                      disabled={isProcessing}
                      className="px-6 py-2 bg-white border border-rose-200 text-rose-600 rounded-lg hover:bg-rose-50 font-bold disabled:opacity-50"
                    >
                      Tolak
                    </button>
                    <button
                      onClick={() => handleTerima(selectedPendaftar.id)}
                      disabled={isProcessing}
                      className="px-6 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 font-bold disabled:opacity-50"
                    >
                      Terima Pendaftar
                    </button>
                  </>
                )}
                {selectedPendaftar.status !== 'menunggu' && (
                  <button
                    onClick={() => setSelectedPendaftar(null)}
                    className="px-6 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 font-bold"
                  >
                    Tutup
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
