"use client";

import { useState, useTransition, useEffect, useMemo, useCallback } from "react";
import { format, isValid, parse } from "date-fns";
import { Plus, Trash2, ArrowDownRight, ArrowUpRight, Calendar, Download, Sparkles } from "lucide-react";
import { tambahTransaksiBukuKas, hapusTransaksiBukuKas, getBukuKasLengkap, BukuKasEntry } from "./actions";
import { showSuccess, showError, showConfirm } from "@/lib/sweetalert";
import { useForm } from "react-hook-form";
import { NominalInput } from "@/components/ui/nominal-input";
import { DatePicker } from "@/components/ui/date-picker";
import { DataTable } from "@/components/ui/data-table/data-table";
import { DataTableColumnHeader } from "@/components/ui/data-table/data-table-column-header";
import type { ColumnDef } from "@tanstack/react-table";
import { formatDateID, getWibDateParts } from "@/lib/date";
import * as XLSX from 'xlsx';

const BULAN_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

export function BukuKasClient() {
  const wibNow = getWibDateParts();
  const [bulan, setBulan] = useState(wibNow.month);
  const [tahun, setTahun] = useState(wibNow.year);
  const [data, setData] = useState<BukuKasEntry[]>([]);
  const [totalPemasukan, setTotalPemasukan] = useState(0);
  const [totalPengeluaran, setTotalPengeluaran] = useState(0);
  const [totalTitipanTabungan, setTotalTitipanTabungan] = useState(0);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [filter, setFilter] = useState<'semua' | 'pemasukan' | 'pengeluaran'>('semua');

  const { register, handleSubmit, reset, watch, setValue } = useForm<{
    jenis: 'pemasukan' | 'pengeluaran';
    sumberDana?: string;
    kategoriManual?: string;
    nominal: number;
    keterangan: string;
    tanggal: string;
  }>({
    defaultValues: {
      jenis: 'pemasukan',
      nominal: 0,
      tanggal: format(new Date(), 'yyyy-MM-dd'),
      sumberDana: 'lainnya'
    }
  });

  const watchJenis = watch("jenis");
  const watchSumberDana = watch("sumberDana");
  const watchNominal = watch("nominal");
  const watchTanggal = watch("tanggal");

  const fetchData = useCallback(() => {
    setLoading(true);
    getBukuKasLengkap(bulan, tahun).then((res) => {
      if (res.success) {
        setData(res.data);
        setTotalPemasukan(res.totalPemasukan);
        setTotalPengeluaran(res.totalPengeluaran);
        setTotalTitipanTabungan(res.totalTitipanTabungan);
      }
      setLoading(false);
    }).catch((err: unknown) => {
      console.error(err);
      setLoading(false);
    });
  }, [bulan, tahun]);

  useEffect(() => {
    let active = true;
    getBukuKasLengkap(bulan, tahun).then((res) => {
      if (!active) return;
      if (res.success) {
        setData(res.data);
        setTotalPemasukan(res.totalPemasukan);
        setTotalPengeluaran(res.totalPengeluaran);
        setTotalTitipanTabungan(res.totalTitipanTabungan);
      }
      setLoading(false);
    }).catch((err: unknown) => {
      console.error(err);
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [bulan, tahun]);

  const onSubmit = (formData: {
    jenis: 'pemasukan' | 'pengeluaran';
    sumberDana?: string;
    kategoriManual?: string;
    nominal: number;
    keterangan: string;
    tanggal: string;
  }) => {
    startTransition(async () => {
      try {
        const finalKategori = formData.sumberDana === 'lainnya' ? formData.kategoriManual : formData.sumberDana;

        await tambahTransaksiBukuKas({
          jenis: formData.jenis,
          kategori: finalKategori || 'Lain-lain',
          nominal: Number(formData.nominal),
          keterangan: formData.keterangan,
          tanggal: new Date(`${formData.tanggal}T12:00:00+07:00`)
        });

        setIsModalOpen(false);
        reset();
        showSuccess("Berhasil", "Transaksi berhasil ditambahkan");
        fetchData(); // Refresh data
      } catch {
        showError("Gagal", "Terjadi kesalahan saat menambah transaksi");
      }
    });
  };

  const handleHapus = useCallback(async (id: string) => {
    const confirmed = await showConfirm(
      "Hapus Transaksi?",
      "Apakah Anda yakin ingin menghapus catatan transaksi ini? Data akan hilang permanen."
    );
    if (!confirmed) return;

    startTransition(async () => {
      try {
        await hapusTransaksiBukuKas(id);
        showSuccess("Berhasil", "Transaksi dihapus");
        fetchData();
      } catch {
        showError("Gagal", "Gagal menghapus transaksi");
      }
    });
  }, [fetchData]);

  const handleExportExcel = () => {
    const wsData = data.map((d, index) => ({
      "No": index + 1,
      "Tanggal": formatDateID(d.tanggal),
      "Jenis": d.jenis.toUpperCase(),
      "Kategori": d.kategori,
      "Keterangan": d.keterangan || '-',
      "Pemasukan": d.jenis === 'pemasukan' ? d.nominal : 0,
      "Pengeluaran": d.jenis === 'pengeluaran' ? d.nominal : 0,
      "Admin": d.namaAdmin || '-',
      "Otomatis": d.isOtomatis ? 'Ya' : 'Tidak'
    }));

    const ws = XLSX.utils.json_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Buku Kas");
    XLSX.writeFile(wb, `Buku_Kas_${BULAN_NAMES[bulan-1]}_${tahun}.xlsx`);
  };

  const filteredData = useMemo(
    () => data.filter(d => filter === 'semua' ? true : d.jenis === filter),
    [data, filter]
  );
  const saldo = totalPemasukan - totalPengeluaran;

  const columns = useMemo<ColumnDef<BukuKasEntry>[]>(() => [
    {
      accessorKey: "tanggal",
      header: ({ column }) => <DataTableColumnHeader column={column} label="Tanggal" />,
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-slate-700 font-medium">
          {formatDateID(row.original.tanggal)}
        </span>
      ),
    },
    {
      accessorKey: "kategori",
      header: ({ column }) => <DataTableColumnHeader column={column} label="Kategori" />,
      cell: ({ row }) => {
        const tx = row.original;
        return (
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border ${
            tx.jenis === 'pemasukan'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
              : 'bg-rose-50 text-rose-700 border-rose-100'
          }`}>
            {tx.jenis === 'pemasukan' ? <ArrowDownRight className="w-3 h-3" /> : <ArrowUpRight className="w-3 h-3" />}
            {tx.kategori}
          </span>
        );
      },
    },
    {
      accessorKey: "keterangan",
      header: "Keterangan",
      cell: ({ row }) => {
        const tx = row.original;
        return (
          <div className="flex items-center gap-2 text-slate-600">
            {tx.isOtomatis && (
              <span title="Dihitung Otomatis oleh Sistem" className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-100 text-indigo-600 shrink-0">
                <Sparkles className="w-3 h-3" />
              </span>
            )}
            <span className="line-clamp-2">{tx.keterangan || '-'}</span>
          </div>
        );
      },
    },
    {
      accessorKey: "nominal",
      header: ({ column }) => (
        <div className="flex justify-end">
          <DataTableColumnHeader column={column} label="Nominal (Rp)" />
        </div>
      ),
      cell: ({ row }) => {
        const tx = row.original;
        return (
          <div className={`font-bold text-right whitespace-nowrap ${tx.jenis === 'pemasukan' ? 'text-emerald-600' : 'text-rose-600'}`}>
            {tx.jenis === 'pemasukan' ? '+' : '-'} {new Intl.NumberFormat('id-ID').format(tx.nominal)}
          </div>
        );
      },
    },
    {
      accessorKey: "namaAdmin",
      header: "Pencatat",
      cell: ({ row }) => (
        <span className="text-slate-500 whitespace-nowrap">{row.original.namaAdmin || '-'}</span>
      ),
    },
    {
      id: "actions",
      header: () => <div className="text-center">Aksi</div>,
      cell: ({ row }) => {
        const tx = row.original;
        return (
          <div className="text-center">
            {!tx.isOtomatis ? (
              <button
                onClick={() => handleHapus(tx.id)}
                disabled={isPending}
                className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors disabled:opacity-50 inline-flex"
                title="Hapus"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            ) : (
              <span className="text-xs text-slate-300 italic">Otomatis</span>
            )}
          </div>
        );
      },
    },
  ], [handleHapus, isPending]);

  return (
    <div className="space-y-6">
      
      {/* Dashboard Bento */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <p className="text-sm font-medium text-slate-500 mb-1">Uang Masuk Lembaga</p>
          <p className="text-2xl font-bold text-emerald-600">Rp {new Intl.NumberFormat('id-ID').format(totalPemasukan)}</p>
          <p className="text-xs text-slate-400 mt-2">Sesuai tanggal diterima bulan ini (termasuk potong saldo)</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
          <p className="text-sm font-medium text-slate-500 mb-1">Total Pengeluaran</p>
          <p className="text-2xl font-bold text-rose-600">Rp {new Intl.NumberFormat('id-ID').format(totalPengeluaran)}</p>
          <p className="text-xs text-slate-400 mt-2">Kafalah (+ bonus/potongan) &amp; pengeluaran manual</p>
        </div>
        <div className="bg-slate-800 p-5 rounded-2xl border border-slate-700 shadow-sm text-white flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-slate-700 rounded-full opacity-50"></div>
          <div className="relative z-10">
            <p className="text-sm font-medium text-slate-300 mb-1">Saldo Bersih Bulan Ini</p>
            <p className="text-2xl font-bold">Rp {new Intl.NumberFormat('id-ID').format(saldo)}</p>
            <p className="text-xs text-slate-400 mt-2">Pemasukan dikurangi pengeluaran lembaga</p>
          </div>
        </div>
        <div className="bg-sky-50 p-5 rounded-2xl border border-sky-200 shadow-sm flex flex-col justify-between">
          <p className="text-sm font-medium text-sky-700 mb-1">Saldo Titipan Tabungan</p>
          <p className="text-2xl font-bold text-sky-800">Rp {new Intl.NumberFormat('id-ID').format(totalTitipanTabungan)}</p>
          <p className="text-xs text-sky-600 mt-2">Uang titipan wali santri (bukan pendapatan lembaga)</p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm sticky top-0 z-20">
        
        <div className="flex bg-slate-100 rounded-lg p-1 w-full md:w-auto">
          <button 
            onClick={() => setFilter('semua')}
            className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-colors ${filter === 'semua' ? 'bg-white shadow-sm text-slate-800' : 'text-slate-500 hover:text-slate-700'}`}
          >
            Semua
          </button>
          <button 
            onClick={() => setFilter('pemasukan')}
            className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-colors ${filter === 'pemasukan' ? 'bg-white shadow-sm text-emerald-700' : 'text-slate-500 hover:text-slate-700'}`}
          >
            Pemasukan
          </button>
          <button 
            onClick={() => setFilter('pengeluaran')}
            className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-colors ${filter === 'pengeluaran' ? 'bg-white shadow-sm text-rose-700' : 'text-slate-500 hover:text-slate-700'}`}
          >
            Pengeluaran
          </button>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="flex items-center gap-2 border border-slate-300 rounded-lg px-3 py-2 bg-slate-50">
            <Calendar className="w-4 h-4 text-slate-500" />
            <select
              value={bulan}
              onChange={(e) => setBulan(Number(e.target.value))}
              className="bg-transparent text-sm focus:outline-none font-medium text-slate-700 cursor-pointer"
            >
              {BULAN_NAMES.map((b, i) => (
                <option key={b} value={i + 1}>{b}</option>
              ))}
            </select>
            <span className="text-slate-300">|</span>
            <select
              value={tahun}
              onChange={(e) => setTahun(Number(e.target.value))}
              className="bg-transparent text-sm focus:outline-none font-medium text-slate-700 cursor-pointer"
            >
              {[new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1].map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <button 
            onClick={handleExportExcel}
            className="flex items-center gap-2 bg-emerald-100 text-emerald-700 hover:bg-emerald-200 px-4 py-2 rounded-lg font-medium transition-colors"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">Export</span> Excel
          </button>

          <button 
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-medium shadow-sm transition-colors"
          >
            <Plus className="w-5 h-5" />
            <span className="hidden sm:inline">Transaksi</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 md:p-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <div className="animate-spin w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full mb-4"></div>
            <p>Merangkum buku kas...</p>
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={filteredData}
            globalSearch
            searchPlaceholder="Cari kategori, keterangan, atau pencatat..."
            getRowId={(row) => row.id}
            rowClassName={(tx) => (tx.isOtomatis ? 'bg-slate-50/50' : '')}
            emptyMessage="Tidak ada transaksi ditemukan pada bulan ini."
          />
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h2 className="text-lg font-bold text-slate-800">Tambah Transaksi Manual</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <span className="text-2xl leading-none">&times;</span>
              </button>
            </div>
            
            <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Jenis Transaksi</label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="cursor-pointer">
                    <input type="radio" value="pemasukan" {...register("jenis")} className="peer sr-only" />
                    <div className="text-center px-3 py-2.5 rounded-lg border border-slate-200 peer-checked:border-emerald-500 peer-checked:bg-emerald-50 peer-checked:text-emerald-700 font-medium transition-colors">
                      Pemasukan
                    </div>
                  </label>
                  <label className="cursor-pointer">
                    <input type="radio" value="pengeluaran" {...register("jenis")} className="peer sr-only" />
                    <div className="text-center px-3 py-2.5 rounded-lg border border-slate-200 peer-checked:border-rose-500 peer-checked:bg-rose-50 peer-checked:text-rose-700 font-medium transition-colors">
                      Pengeluaran
                    </div>
                  </label>
                </div>
              </div>

              {watchJenis === 'pengeluaran' ? (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Sumber Dana (Kategori)</label>
                  <select 
                    {...register("sumberDana")}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 bg-white cursor-pointer"
                  >
                    <option value="lainnya">Manual / Lainnya...</option>
                    <option value="Kas Umum">Kas Umum</option>
                    <option value="Infaq Santri">Infaq Santri</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Kategori Pemasukan</label>
                  <select 
                    {...register("sumberDana")}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 bg-white cursor-pointer"
                  >
                    <option value="Donasi">Donasi</option>
                    <option value="Bantuan Sosial">Bantuan Sosial</option>
                    <option value="Hibah">Hibah</option>
                    <option value="lainnya">Lainnya...</option>
                  </select>
                </div>
              )}

              {watchSumberDana === 'lainnya' && (
                <div className="animate-in fade-in slide-in-from-top-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Kategori Spesifik</label>
                  <input 
                    type="text" 
                    {...register("kategoriManual", { required: watchSumberDana === 'lainnya' })} 
                    placeholder="Misal: Acara 17-an, Mabit, Mukhoyam"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nominal (Rp)</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 font-medium">Rp</span>
                  <input type="hidden" {...register("nominal", { required: true, min: 1 })} />
                  <NominalInput
                    value={watchNominal}
                    onValueChange={(val) => setValue("nominal", val, { shouldValidate: true })}
                    placeholder="0"
                    required
                    className="w-full pl-10 pr-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal</label>
                <input type="hidden" {...register("tanggal", { required: true })} />
                <DatePicker
                  date={(() => {
                    if (!watchTanggal) return undefined;
                    const p = parse(watchTanggal, "yyyy-MM-dd", new Date());
                    return isValid(p) ? p : undefined;
                  })()}
                  setDate={(d) => setValue("tanggal", d ? format(d, "yyyy-MM-dd") : "", { shouldValidate: true })}
                  placeholder="DD/MM/YYYY"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Keterangan / Rincian Tambahan</label>
                <textarea 
                  {...register("keterangan")} 
                  rows={2}
                  placeholder="Penjelasan ringkas transaksi"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button 
                  type="button" 
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 px-4 py-2 border border-slate-300 text-slate-700 rounded-lg font-medium hover:bg-slate-50 transition-colors"
                >
                  Batal
                </button>
                <button 
                  type="submit" 
                  disabled={isPending}
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50"
                >
                  {isPending ? "Menyimpan..." : "Simpan Transaksi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
