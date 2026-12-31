"use client";

import { useMemo, useState } from "react";
import { Clock, History, Loader2, RefreshCw, Search, X } from "lucide-react";
import type { RiwayatScanAbsenItem } from "@/app/absensi/actions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ScanHistoryModalProps {
  open: boolean;
  onClose: () => void;
  items: RiwayatScanAbsenItem[];
  tanggalLabel: string;
  isLoading: boolean;
  errorMessage: string | null;
  onRefresh: () => void;
}

type JenisFilter = "semua" | "masuk" | "pulang";

const STATUS_BADGE_MAP: Record<string, { label: string; className: string }> = {
  hadir: { label: "Masuk • Hadir", className: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" },
  terlambat: { label: "Masuk • Terlambat", className: "bg-amber-500/20 text-amber-300 border-amber-500/30" },
  pulang: { label: "Pulang", className: "bg-sky-500/20 text-sky-300 border-sky-500/30" },
  "pulang cepat": { label: "Pulang Cepat", className: "bg-orange-500/20 text-orange-300 border-orange-500/30" },
};

const METODE_LABEL_MAP: Record<string, string> = {
  qr: "QR",
  manual: "Manual",
  wajah: "Wajah",
};

export function ScanHistoryModal({
  open,
  onClose,
  items,
  tanggalLabel,
  isLoading,
  errorMessage,
  onRefresh,
}: ScanHistoryModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [jenisFilter, setJenisFilter] = useState<JenisFilter>("semua");
  const [onlyQr, setOnlyQr] = useState(false);

  const summary = useMemo(() => {
    let masuk = 0;
    let pulang = 0;
    for (const item of items) {
      if (onlyQr && item.metodeScan !== "qr") continue;
      if (item.jenisAbsen === "pulang") pulang += 1;
      else masuk += 1;
    }
    return { total: masuk + pulang, masuk, pulang };
  }, [items, onlyQr]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (onlyQr && item.metodeScan !== "qr") return false;
      if (jenisFilter !== "semua" && item.jenisAbsen !== jenisFilter) return false;
      if (!q) return true;
      return (
        item.namaLengkap.toLowerCase().includes(q) ||
        item.nomorInduk.toLowerCase().includes(q) ||
        item.halaqoh.toLowerCase().includes(q)
      );
    });
  }, [items, jenisFilter, onlyQr, searchQuery]);

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <DialogContent
        showCloseButton={false}
        className="z-[60] w-[calc(100%-1.5rem)] max-w-lg max-h-[85vh] bg-slate-900 border border-slate-700 text-slate-100 p-4 sm:p-5 rounded-2xl shadow-2xl flex flex-col gap-3 ring-0"
      >
        <DialogHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
          <div className="min-w-0">
            <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-bold text-white">
              <History className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>History Scan Absen</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400 mt-1">
              Hari ini • {tanggalLabel || "-"} (WIB)
            </DialogDescription>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors disabled:opacity-50"
              title="Muat Ulang History"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors"
              title="Tutup History"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </DialogHeader>

        {/* Ringkasan */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-slate-800/80 border border-slate-700/70 px-3 py-2 text-center">
            <p className="text-[11px] text-slate-400">Total</p>
            <p className="text-lg font-bold text-white tabular-nums">{summary.total}</p>
          </div>
          <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/25 px-3 py-2 text-center">
            <p className="text-[11px] text-emerald-300/80">Masuk</p>
            <p className="text-lg font-bold text-emerald-400 tabular-nums">{summary.masuk}</p>
          </div>
          <div className="rounded-xl bg-amber-950/40 border border-amber-500/25 px-3 py-2 text-center">
            <p className="text-[11px] text-amber-300/80">Pulang</p>
            <p className="text-lg font-bold text-amber-400 tabular-nums">{summary.pulang}</p>
          </div>
        </div>

        {/* Pencarian & Filter */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, NIS/NIP, atau halaqoh..."
              className="w-full pl-9 pr-8 py-2 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                title="Hapus pencarian"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(["semua", "masuk", "pulang"] as const).map((tab) => {
                const isActive = jenisFilter === tab;
                const label = tab === "semua" ? "Semua" : tab === "masuk" ? "Masuk" : "Pulang";
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setJenisFilter(tab)}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors border ${
                      isActive
                        ? "bg-emerald-600 text-white border-emerald-500"
                        : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setOnlyQr((prev) => !prev)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors border ${
                onlyQr
                  ? "bg-blue-600 text-white border-blue-500"
                  : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
              }`}
              title="Tampilkan hanya hasil scan QR"
            >
              QR Saja
            </button>
          </div>
        </div>

        {/* Daftar Riwayat */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
          {errorMessage ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-4 text-center">
              <p className="text-sm text-rose-300">{errorMessage}</p>
              <button
                type="button"
                onClick={onRefresh}
                className="mt-3 px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white border border-slate-700"
              >
                Coba Lagi
              </button>
            </div>
          ) : isLoading && items.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
              <p className="text-xs">Memuat history scan hari ini...</p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 text-center rounded-xl border border-dashed border-slate-700 text-slate-400">
              <Clock className="w-7 h-7 mx-auto mb-2 opacity-50" />
              <p className="text-sm font-medium text-slate-300">
                {items.length === 0 ? "Belum ada absensi hari ini" : "Data tidak ditemukan"}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {items.length === 0
                  ? "Scan QR santri atau guru akan tampil otomatis di sini."
                  : "Ubah kata kunci pencarian atau filter."}
              </p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const badge = STATUS_BADGE_MAP[item.statusKehadiran] ?? {
                label: item.jenisAbsen === "pulang" ? "Pulang" : "Masuk",
                className: "bg-slate-700 text-slate-200 border-slate-600",
              };
              const metodeLabel = METODE_LABEL_MAP[item.metodeScan] ?? item.metodeScan.toUpperCase();

              return (
                <div
                  key={item.id}
                  className="rounded-xl bg-slate-800/70 border border-slate-700/70 px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-white truncate">{item.namaLengkap}</p>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                          item.kategori === "Guru"
                            ? "bg-purple-500/20 text-purple-300"
                            : "bg-slate-700 text-slate-300"
                        }`}
                      >
                        {item.kategori}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {item.nomorInduk} • {item.halaqoh}
                    </p>
                  </div>

                  <div className="shrink-0 flex flex-col items-end gap-1">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-slate-700/80 text-[10px] font-semibold text-slate-300">
                        {metodeLabel}
                      </span>
                      <span className="text-xs font-bold text-white tabular-nums">{item.waktu}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
