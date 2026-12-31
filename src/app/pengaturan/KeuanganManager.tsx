"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Plus, Edit2, Trash2, ShieldAlert } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { showConfirm, showSuccess, showError } from "@/lib/sweetalert";
import { createPengaturan, updatePengaturan, deletePengaturan, getPengaturanKeuangan } from "./actions_keuangan";
import { NominalInput } from "@/components/ui/nominal-input";
import { DataTable } from "@/components/ui/data-table/data-table";
import { DataTableColumnHeader } from "@/components/ui/data-table/data-table-column-header";
import { getWibDateParts } from "@/lib/date";
import type { ColumnDef } from "@tanstack/react-table";

interface PengaturanKeuanganItem {
  id: string;
  kode: string | null;
  namaPembayaran: string;
  nominalDefault: number;
  nominalSaudara: number;
  mulaiBulan: number | null;
  mulaiTahun: number | null;
}

const BULAN_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

const schema = z.object({
  namaPembayaran: z.string().min(1, "Nama pembayaran wajib diisi"),
  nominalDefault: z.coerce.number().min(0, "Nominal tidak boleh negatif"),
  nominalSaudara: z.coerce.number().min(0, "Nominal tidak boleh negatif"),
  mulaiBulan: z.coerce.number().min(0).max(12).optional(),
  mulaiTahun: z.coerce.number().optional(),
});

type KeuanganFormValues = z.infer<typeof schema>;

export function KeuanganManager() {
  const wibNow = getWibDateParts();
  const [data, setData] = useState<PengaturanKeuanganItem[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const yearOptions = useMemo(
    () => [wibNow.year - 1, wibNow.year, wibNow.year + 1, wibNow.year + 2],
    [wibNow.year]
  );

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    const res = await getPengaturanKeuangan();
    setData(res);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      namaPembayaran: "",
      nominalDefault: 0,
      nominalSaudara: 0,
      mulaiBulan: 0,
      mulaiTahun: wibNow.year,
    }
  });
  const watchNominalDefault = form.watch("nominalDefault") as number;
  const watchNominalSaudara = form.watch("nominalSaudara") as number;

  const onSubmit = async (values: KeuanganFormValues) => {
    setIsSaving(true);
    try {
      const payload = {
        namaPembayaran: values.namaPembayaran,
        nominalDefault: values.nominalDefault,
        nominalSaudara: values.nominalSaudara,
        mulaiBulan: values.mulaiBulan && values.mulaiBulan >= 1 ? values.mulaiBulan : null,
        mulaiTahun: values.mulaiBulan && values.mulaiBulan >= 1 && values.mulaiTahun && values.mulaiTahun >= 2020 ? values.mulaiTahun : null,
      };
      if (editingId) {
        await updatePengaturan(editingId, payload);
        showSuccess("Berhasil", "Pengaturan pembayaran berhasil diperbarui");
      } else {
        await createPengaturan(payload);
        showSuccess("Berhasil", "Pengaturan pembayaran berhasil ditambahkan");
      }
      setIsDialogOpen(false);
      fetchData();
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Terjadi kesalahan";
      showError("Gagal", msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = useCallback(async (id: string, kode: string | null) => {
    if (kode === "KAS_BULANAN" || kode === "INFAQ_BULANAN") {
      showError("Ditolak", "Pengaturan bawaan sistem tidak bisa dihapus.");
      return;
    }

    const confirmed = await showConfirm("Hapus Pengaturan?", "Anda yakin ingin menghapus pengaturan pembayaran ini?");
    if (confirmed) {
      setIsSaving(true);
      try {
        await deletePengaturan(id);
        showSuccess("Berhasil", "Pengaturan berhasil dihapus");
        await fetchData();
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : "Terjadi kesalahan";
        showError("Gagal", msg);
      } finally {
        setIsSaving(false);
      }
    }
  }, [fetchData]);

  const openEdit = useCallback((item: PengaturanKeuanganItem) => {
    setEditingId(item.id);
    form.reset({
      namaPembayaran: item.namaPembayaran,
      nominalDefault: item.nominalDefault,
      nominalSaudara: item.nominalSaudara,
      mulaiBulan: item.mulaiBulan || 0,
      mulaiTahun: item.mulaiTahun || wibNow.year,
    });
    setIsDialogOpen(true);
  }, [form, wibNow.year]);

  const columns = useMemo<ColumnDef<PengaturanKeuanganItem>[]>(() => [
    {
      accessorKey: "namaPembayaran",
      header: ({ column }) => <DataTableColumnHeader column={column} label="Nama Pembayaran" />,
      cell: ({ row }) => <div className="font-medium text-slate-800">{row.original.namaPembayaran}</div>,
    },
    {
      accessorKey: "kode",
      header: "Tipe Sistem",
      cell: ({ row }) =>
        row.original.kode === 'KAS_BULANAN' || row.original.kode === 'INFAQ_BULANAN' ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
            <ShieldAlert className="w-3 h-3" />
            {row.original.kode === 'KAS_BULANAN' ? 'Sistem (Kas Utama)' : 'Sistem (Infaq Utama)'}
          </span>
        ) : (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
            Kustom
          </span>
        ),
    },
    {
      accessorKey: "nominalDefault",
      header: ({ column }) => <DataTableColumnHeader column={column} label="Nominal Default" />,
      cell: ({ row }) => (
        <span className="font-medium text-slate-700">Rp {row.original.nominalDefault.toLocaleString('id-ID')}</span>
      ),
    },
    {
      accessorKey: "nominalSaudara",
      header: ({ column }) => <DataTableColumnHeader column={column} label="Nominal (Ada Saudara)" />,
      cell: ({ row }) => (
        <span className="font-medium text-slate-700">Rp {row.original.nominalSaudara.toLocaleString('id-ID')}</span>
      ),
    },
    {
      id: "mulaiTagihan",
      header: "Mulai Tagihan (Portal Ortu)",
      cell: ({ row }) => {
        const { mulaiBulan, mulaiTahun } = row.original;
        if (!mulaiBulan || !mulaiTahun) {
          return <span className="text-xs text-slate-400">Default / Ikut Tanggal Aktif</span>;
        }
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
            {BULAN_NAMES[mulaiBulan - 1]} {mulaiTahun}
          </span>
        );
      },
    },
    {
      id: "actions",
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="flex items-center justify-end gap-1">
            <button
              onClick={() => openEdit(item)}
              className="p-2 text-indigo-600 hover:bg-indigo-50 rounded transition-colors"
              title="Edit"
            >
              <Edit2 className="w-4 h-4" />
            </button>
            {item.kode !== 'KAS_BULANAN' && item.kode !== 'INFAQ_BULANAN' && (
              <button
                onClick={() => handleDelete(item.id, item.kode)}
                className="p-2 text-rose-600 hover:bg-rose-50 rounded transition-colors"
                title="Hapus"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        );
      },
    },
  ], [handleDelete, openEdit]);

  const openAdd = () => {
    setEditingId(null);
    form.reset({
      namaPembayaran: "",
      nominalDefault: 0,
      nominalSaudara: 0,
      mulaiBulan: 0,
      mulaiTahun: wibNow.year,
    });
    setIsDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Pengaturan Keuangan</h1>
          <p className="text-slate-500">Kelola besaran nominal dan bulan mulai tagihan untuk Portal Orang Tua.</p>
        </div>
        <button 
          onClick={openAdd}
          className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-5 h-5" />
          Tambah Pembayaran
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 md:p-6">
        {isLoading ? (
          <div className="py-12 text-center text-slate-500">Memuat pengaturan keuangan...</div>
        ) : (
          <DataTable
            columns={columns}
            data={data}
            searchKey="namaPembayaran"
            searchPlaceholder="Cari nama pembayaran..."
            getRowId={(row) => row.id}
            rowClassName={(item) => (item.kode === 'KAS_BULANAN' || item.kode === 'INFAQ_BULANAN' ? 'bg-amber-50/30' : '')}
            emptyMessage="Belum ada pengaturan keuangan."
          />
        )}
      </div>

      {isDialogOpen && (
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
            <div className="p-6 border-b border-slate-100 bg-slate-50">
              <h2 className="text-xl font-bold text-slate-800">{editingId ? "Edit Pembayaran" : "Tambah Pembayaran"}</h2>
            </div>
            <div className="p-6">
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Nama Pembayaran</label>
                  <input {...form.register("namaPembayaran")} className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500" placeholder="Misal: Uang Pangkal" />
                  {form.formState.errors.namaPembayaran && <span className="text-xs text-rose-500">{form.formState.errors.namaPembayaran.message}</span>}
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Nominal Default (Normal)</label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-slate-500">Rp</span>
                    <input type="hidden" {...form.register("nominalDefault")} />
                    <NominalInput
                      value={watchNominalDefault}
                      allowZero
                      onValueChange={(val) => form.setValue("nominalDefault", val, { shouldValidate: true })}
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                  {form.formState.errors.nominalDefault && <span className="text-xs text-rose-500">{form.formState.errors.nominalDefault.message}</span>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Nominal (Jika Ada Saudara)</label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-slate-500">Rp</span>
                    <input type="hidden" {...form.register("nominalSaudara")} />
                    <NominalInput
                      value={watchNominalSaudara}
                      allowZero
                      onValueChange={(val) => form.setValue("nominalSaudara", val, { shouldValidate: true })}
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Isi sama dengan nominal normal jika tidak ada diskon khusus saudara.</p>
                  {form.formState.errors.nominalSaudara && <span className="text-xs text-rose-500">{form.formState.errors.nominalSaudara.message}</span>}
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Mulai Tagihan di Portal Ortu
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      {...form.register("mulaiBulan")}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    >
                      <option value={0}>Default (Otomatis)</option>
                      {BULAN_NAMES.map((name, idx) => (
                        <option key={name} value={idx + 1}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <select
                      {...form.register("mulaiTahun")}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Menentukan bulan pertama tagihan ini muncul di Portal Orang Tua (mis. Januari 2027).
                  </p>
                </div>

                <div className="flex gap-3 justify-end pt-4 border-t border-slate-100 mt-6">
                  <button type="button" onClick={() => setIsDialogOpen(false)} className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-medium hover:bg-slate-200 transition-colors">Batal</button>
                  <button type="submit" disabled={isSaving} className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-500 transition-colors disabled:opacity-50">
                    {isSaving ? "Menyimpan..." : "Simpan"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
