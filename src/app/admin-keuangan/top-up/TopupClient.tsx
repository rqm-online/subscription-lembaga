"use client";

import { useState, useTransition, useMemo, useCallback } from "react";
import { CheckCircle2, XCircle, Image as ImageIcon, Clock, History } from "lucide-react";
import { setujuiTopup, tolakTopup } from "./actions";
import { showSuccess, showError, showConfirm, showPrompt } from "@/lib/sweetalert";
import { formatDateTimeID } from "@/lib/date";
import { DataTable } from "@/components/ui/data-table/data-table";
import { DataTableColumnHeader } from "@/components/ui/data-table/data-table-column-header";
import type { ColumnDef } from "@tanstack/react-table";

interface TopupData {
  id: string;
  idSantri: string;
  nominal: number;
  buktiUrl: string | null;
  status: string;
  tanggal: Date;
  namaSantri: string | null;
  nomorInduk: string | null;
  jenisPembayaran: string | null;
  angkaUnik: number | null;
  atasNamaPengirim: string | null;
  jamTransfer: string | null;
}

const BULAN_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

interface ParsedItemBadge {
  label: string;
  nominal: number;
  className: string;
}

function parseJenisPembayaranItems(jenis: string | null, totalNet: number): ParsedItemBadge[] {
  if (!jenis || jenis === "tabungan") {
    return [
      {
        label: "Top-Up Tabungan",
        nominal: totalNet,
        className: "bg-sky-50 text-sky-700 border-sky-200",
      },
    ];
  }

  const tokens = jenis.split(",").map((t) => t.trim()).filter(Boolean);
  const items: ParsedItemBadge[] = [];

  for (const token of tokens) {
    const parts = token.split(":");
    const tipe = (parts[0] || "").toLowerCase();
    const nom = Math.floor(Number(parts[1] || 0));

    if (tipe === "tabungan") {
      items.push({
        label: "Tabungan",
        nominal: nom > 0 ? nom : totalNet,
        className: "bg-sky-50 text-sky-700 border-sky-200",
      });
    } else if (tipe === "kas" || tipe === "infaq") {
      const [bStr, tStr] = (parts[2] || "").split("-");
      const bIdx = Number(bStr) - 1;
      const periode = bIdx >= 0 && bIdx < 12 && tStr ? `${BULAN_SHORT[bIdx]} ${tStr}` : (parts[2] || "");
      items.push({
        label: `${tipe === "kas" ? "Kas" : "Infaq"}${periode ? ` ${periode}` : ""}`,
        nominal: nom,
        className:
          tipe === "kas"
            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
            : "bg-indigo-50 text-indigo-700 border-indigo-200",
      });
    } else {
      items.push({
        label: token,
        nominal: nom,
        className: "bg-slate-50 text-slate-700 border-slate-200",
      });
    }
  }

  return items.length > 0
    ? items
    : [
        {
          label: "Pembayaran",
          nominal: totalNet,
          className: "bg-slate-50 text-slate-700 border-slate-200",
        },
      ];
}

function formatRupiahPlain(angka: number): string {
  return new Intl.NumberFormat("id-ID").format(angka);
}

export function TopupClient({ initialData }: { initialData: TopupData[] }) {
  const [data, setData] = useState(initialData);
  const [activeTab, setActiveTab] = useState<"pending" | "riwayat">("pending");
  const [isPending, startTransition] = useTransition();

  const handleSetuju = useCallback(async (t: TopupData) => {
    const netNominal = t.nominal - (t.angkaUnik || 0);
    const items = parseJenisPembayaranItems(t.jenisPembayaran, netNominal);
    const ringkasan = items.map((it) => `${it.label}${it.nominal > 0 ? ` (Rp ${formatRupiahPlain(it.nominal)})` : ""}`).join(", ");
    const hasTabungan = items.some((it) => it.label.toLowerCase().includes("tabungan"));
    const infoPengirim = t.atasNamaPengirim
      ? ` Pengirim: ${t.atasNamaPengirim}${t.jamTransfer ? ` (${t.jamTransfer} WIB)` : ""}.`
      : "";

    const confirmed = await showConfirm(
      "Setujui Pembayaran?",
      `Setujui ${ringkasan} sebesar Rp ${formatRupiahPlain(netNominal)} untuk ${t.namaSantri || "Santri"}?${infoPengirim} ${
        hasTabungan ? "Saldo tabungan/status tagihan akan otomatis diperbarui." : "Status tagihan akan otomatis ditandai lunas."
      }`
    );
    if (!confirmed) return;

    startTransition(async () => {
      try {
        await setujuiTopup(t.id, t.idSantri, t.nominal);
        setData((prev) => prev.map((item) => (item.id === t.id ? { ...item, status: "berhasil" } : item)));
        showSuccess("Berhasil", "Pembayaran berhasil disetujui");
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Terjadi kesalahan sistem";
        showError("Gagal", msg);
      }
    });
  }, []);

  const handleTolak = useCallback(async (t: TopupData) => {
    const confirmed = await showConfirm(
      "Tolak Pembayaran?",
      "Apakah Anda yakin ingin menolak ajuan pembayaran ini?"
    );
    if (!confirmed) return;

    startTransition(async () => {
      try {
        await tolakTopup(t.id);
        setData((prev) => prev.map((item) => (item.id === t.id ? { ...item, status: "gagal" } : item)));
        showSuccess("Berhasil", "Ajuan pembayaran ditolak");
      } catch {
        showError("Gagal", "Terjadi kesalahan sistem");
      }
    });
  }, []);

  const handleHapus = useCallback(async (t: TopupData) => {
    const pwd = await showPrompt("Masukkan password admin untuk menghapus history ini:", "password", "Hapus");
    if (pwd === null) return;

    startTransition(async () => {
      try {
        const { hapusTopup } = await import("./actions");
        await hapusTopup(t.id, pwd);
        setData((prev) => prev.filter((item) => item.id !== t.id));
        showSuccess("Terhapus", "History berhasil dihapus dari database.");
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Terjadi kesalahan sistem";
        showError("Gagal", msg);
      }
    });
  }, []);

  const pendingData = useMemo(() => data.filter((s) => s.status === "pending"), [data]);
  const historyData = useMemo(() => data.filter((s) => s.status !== "pending"), [data]);
  const displayedData = activeTab === "pending" ? pendingData : historyData;

  const columns = useMemo<ColumnDef<TopupData>[]>(
    () => [
      {
        accessorKey: "tanggal",
        header: ({ column }) => <DataTableColumnHeader column={column} label="Tanggal Ajuan" />,
        cell: ({ row }) => (
          <span className="text-slate-700 whitespace-nowrap text-xs sm:text-sm">
            {formatDateTimeID(row.original.tanggal)} WIB
          </span>
        ),
      },
      {
        accessorKey: "namaSantri",
        header: ({ column }) => <DataTableColumnHeader column={column} label="Santri" />,
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-slate-800">{row.original.namaSantri || "-"}</div>
            <div className="text-xs text-slate-500">{row.original.nomorInduk || "-"}</div>
          </div>
        ),
      },
      {
        accessorKey: "nominal",
        header: ({ column }) => <DataTableColumnHeader column={column} label="Nominal & Rincian" />,
        cell: ({ row }) => {
          const t = row.original;
          const netNominal = t.nominal - (t.angkaUnik || 0);
          const items = parseJenisPembayaranItems(t.jenisPembayaran, netNominal);
          return (
            <div className="space-y-1.5">
              <div className="font-semibold text-emerald-600">
                Rp {formatRupiahPlain(netNominal)}
              </div>
              <div className="flex flex-wrap gap-1">
                {items.map((item, idx) => (
                  <span
                    key={`${t.id}-${idx}`}
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${item.className}`}
                  >
                    {item.label}
                    {item.nominal > 0 && items.length > 1 ? ` · ${formatRupiahPlain(item.nominal)}` : ""}
                  </span>
                ))}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "atasNamaPengirim",
        header: "Info Transfer",
        cell: ({ row }) => {
          const t = row.original;
          if (!t.atasNamaPengirim && !t.jamTransfer) {
            return <span className="text-xs text-slate-400">-</span>;
          }
          return (
            <div className="text-xs space-y-0.5 whitespace-nowrap">
              <div className="font-semibold text-slate-800">a.n. {t.atasNamaPengirim || "-"}</div>
              <div className="font-mono text-slate-500">Jam {t.jamTransfer || "-"} WIB</div>
            </div>
          );
        },
      },
      {
        accessorKey: "buktiUrl",
        header: "Bukti",
        cell: ({ row }) =>
          row.original.buktiUrl ? (
            <a
              href={row.original.buktiUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline whitespace-nowrap"
            >
              <ImageIcon className="w-3 h-3" /> Lihat Bukti
            </a>
          ) : (
            <span className="text-xs text-slate-400 whitespace-nowrap">Tanpa bukti</span>
          ),
      },
      {
        accessorKey: "status",
        header: ({ column }) => <DataTableColumnHeader column={column} label="Status" />,
        cell: ({ row }) => {
          const st = row.original.status;
          if (st === "pending")
            return (
              <span className="inline-flex items-center gap-1 text-orange-600 font-medium text-xs sm:text-sm">
                <Clock className="w-4 h-4" /> Pending
              </span>
            );
          if (st === "berhasil")
            return (
              <span className="inline-flex items-center gap-1 text-emerald-600 font-medium text-xs sm:text-sm">
                <CheckCircle2 className="w-4 h-4" /> Berhasil
              </span>
            );
          return (
            <span className="inline-flex items-center gap-1 text-rose-600 font-medium text-xs sm:text-sm">
              <XCircle className="w-4 h-4" /> Ditolak
            </span>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Aksi</div>,
        cell: ({ row }) => {
          const t = row.original;
          return (
            <div className="text-right">
              {t.status === "pending" ? (
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => handleSetuju(t)}
                    disabled={isPending}
                    className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50"
                  >
                    Setuju
                  </button>
                  <button
                    onClick={() => handleTolak(t)}
                    disabled={isPending}
                    className="px-3 py-1.5 bg-rose-100 text-rose-700 rounded-lg text-sm font-medium hover:bg-rose-200 transition-colors disabled:opacity-50"
                  >
                    Tolak
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-end gap-3">
                  <span className="text-slate-400 text-xs">Selesai</span>
                  <button
                    onClick={() => handleHapus(t)}
                    disabled={isPending}
                    className="text-xs text-rose-500 hover:text-rose-700 underline disabled:opacity-50"
                  >
                    Hapus
                  </button>
                </div>
              )}
            </div>
          );
        },
      },
    ],
    [handleHapus, handleSetuju, handleTolak, isPending]
  );

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 md:p-6 space-y-4">
      {/* Tab Pemisah Menunggu vs Riwayat Lengkap */}
      <div className="flex flex-wrap gap-2 bg-slate-100 p-1 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setActiveTab("pending")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
            activeTab === "pending"
              ? "bg-white text-orange-700 shadow-sm"
              : "text-slate-500 hover:text-slate-700"
          }`}
        >
          <Clock className="w-4 h-4" />
          Menunggu Verifikasi
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-bold ${
              pendingData.length > 0 ? "bg-orange-100 text-orange-700" : "bg-slate-200 text-slate-600"
            }`}
          >
            {pendingData.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("riwayat")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
            activeTab === "riwayat"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-500 hover:text-slate-700"
          }`}
        >
          <History className="w-4 h-4" />
          Riwayat Lengkap
          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-200 text-slate-600">
            {historyData.length}
          </span>
        </button>
      </div>

      <DataTable
        columns={columns}
        data={displayedData}
        globalSearch
        searchPlaceholder="Cari nama santri, NIS, atau pengirim..."
        getRowId={(row) => row.id}
        emptyMessage={
          activeTab === "pending"
            ? "Tidak ada ajuan yang menunggu verifikasi."
            : "Belum ada riwayat verifikasi."
        }
      />
    </div>
  );
}
