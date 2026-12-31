"use client";

import { useState, useMemo } from "react";
import { ArrowLeft, BookOpen, Clock, Plus, Search, LogOut, CheckSquare, Square, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { tambahSetoranMutabaahBatch, editMutabaahGuru, hapusMutabaahGuru } from "./actions";
import { showSuccess, showError, showConfirm } from "@/lib/sweetalert";
import { logoutGuru } from "../actions";
import { DataTable } from "@/components/ui/data-table/data-table";
import { getMutabaahRiwayatColumns } from "./columns";
import { DatePicker } from "@/components/ui/date-picker";
import { getWibDateParts } from "@/lib/date";
import { useTenantBasePath } from "@/lib/tenant-path";

interface SantriGuruItem {
  id: string;
  namaLengkap: string;
  nomorInduk: string;
  idHalaqoh: string;
  namaHalaqoh: string;
}

interface RiwayatMutabaahItem {
  id: string;
  jenis: string;
  capaian: string;
  tanggal: string;
  isSeenByOrtu: boolean | null;
  catatanOrtu: string | null;
  catatanGuru: string | null;
  waktuDibuat: Date;
  idSantri: string;
  namaSantri: string;
  inputOleh: string;
}

interface HalaqohOption {
  id: string;
  namaHalaqoh: string;
  jumlahSantri: number;
}

export function MutabaahGuruClient({
  listSantri,
  riwayat,
}: {
  profil: unknown;
  listSantri: SantriGuruItem[];
  riwayat: RiwayatMutabaahItem[];
}) {
  const router = useRouter();
  const basePath = useTenantBasePath();
  const [activeTab, setActiveTab] = useState<'input' | 'riwayat'>('input');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  // Daftar halaqah unik yang diajar guru ini
  const halaqohList = useMemo<HalaqohOption[]>(() => {
    const map = new Map<string, HalaqohOption>();
    for (const s of listSantri) {
      const existing = map.get(s.idHalaqoh);
      if (existing) {
        existing.jumlahSantri += 1;
      } else {
        map.set(s.idHalaqoh, {
          id: s.idHalaqoh,
          namaHalaqoh: s.namaHalaqoh,
          jumlahSantri: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.namaHalaqoh.localeCompare(b.namaHalaqoh));
  }, [listSantri]);

  const hasMultipleHalaqoh = halaqohList.length >= 2;

  const [selectedHalaqohId, setSelectedHalaqohId] = useState<string>(
    halaqohList.length === 1 ? halaqohList[0].id : ""
  );
  const [selectedSantriIds, setSelectedSantriIds] = useState<string[]>([]);
  const [jenis, setJenis] = useState<'mengaji' | 'hafalan'>('mengaji');
  const [capaian, setCapaian] = useState("");
  const [catatanGuru, setCatatanGuru] = useState("");
  const [tanggal, setTanggal] = useState<Date | undefined>(new Date());
  const [editId, setEditId] = useState<string | null>(null);
  const [editSantriNama, setEditSantriNama] = useState<string>("");

  // Cache setoran terakhir per santri (dari data riwayat yang sudah ada — tanpa query tambahan)
  const latestCapaianMap = useMemo(() => {
    const map = new Map<string, { jenis: string; capaian: string }>();
    for (const r of riwayat) {
      if (!map.has(r.idSantri)) {
        map.set(r.idSantri, { jenis: r.jenis, capaian: r.capaian });
      }
    }
    return map;
  }, [riwayat]);

  const handleLogout = async () => {
    await logoutGuru();
    router.push(`${basePath}/portal-guru/login`);
  };

  // Santri yang tampil berdasarkan halaqah yang dipilih
  const santriInSelectedHalaqoh = useMemo(() => {
    if (hasMultipleHalaqoh && !selectedHalaqohId) return [];
    if (!selectedHalaqohId) return listSantri;
    return listSantri.filter((s) => s.idHalaqoh === selectedHalaqohId);
  }, [hasMultipleHalaqoh, listSantri, selectedHalaqohId]);

  const filteredSantri = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return santriInSelectedHalaqoh;
    return santriInSelectedHalaqoh.filter(
      (s) =>
        s.namaLengkap.toLowerCase().includes(q) ||
        s.nomorInduk.toLowerCase().includes(q)
    );
  }, [santriInSelectedHalaqoh, search]);

  const handleChangeHalaqoh = (newHalaqohId: string) => {
    setSelectedHalaqohId(newHalaqohId);
    setSelectedSantriIds([]);
    setSearch("");
  };

  const toggleSantriSelection = (id: string) => {
    setSelectedSantriIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllFiltered = () => {
    const filteredIds = filteredSantri.map((s) => s.id);
    setSelectedSantriIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  };

  const handleClearSelection = () => {
    setSelectedSantriIds([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capaian.trim() || !tanggal) {
      return showError("Gagal", "Isi capaian dan pilih tanggal terlebih dahulu!");
    }

    if (!editId && selectedSantriIds.length === 0) {
      return showError("Gagal", "Pilih minimal 1 santri terlebih dahulu!");
    }

    setLoading(true);
    const dateStr = getWibDateParts(tanggal).isoDateString;

    const res = editId
      ? await editMutabaahGuru(editId, jenis, capaian.trim(), dateStr, catatanGuru.trim())
      : await tambahSetoranMutabaahBatch(
          selectedSantriIds,
          jenis,
          capaian.trim(),
          dateStr,
          catatanGuru.trim()
        );
    setLoading(false);

    if (res.success) {
      showSuccess("Tersimpan!", res.message);
      setCapaian("");
      setCatatanGuru("");
      setSelectedSantriIds([]);
      setEditId(null);
      setEditSantriNama("");
      setActiveTab('riwayat');
      router.refresh();
    } else {
      showError("Gagal", res.message);
    }
  };

  const handleEdit = (item: RiwayatMutabaahItem) => {
    setEditId(item.id);
    setEditSantriNama(item.namaSantri);
    setSelectedSantriIds([item.idSantri]);
    setJenis(item.jenis === 'hafalan' ? 'hafalan' : 'mengaji');
    setCapaian(item.capaian);
    setTanggal(item.tanggal ? new Date(`${item.tanggal.slice(0, 10)}T12:00:00+07:00`) : new Date());
    setCatatanGuru(item.catatanGuru || "");
    setActiveTab('input');
  };

  const handleDelete = async (id: string) => {
    const confirm = await showConfirm("Hapus Setoran?", "Data yang dihapus tidak bisa dikembalikan.");
    if (confirm) {
      setLoading(true);
      const res = await hapusMutabaahGuru(id);
      setLoading(false);
      if (res.success) {
        showSuccess("Terhapus!", res.message);
        router.refresh();
      } else {
        showError("Gagal", res.message);
      }
    }
  };

  const resetForm = () => {
    setEditId(null);
    setEditSantriNama("");
    setSelectedSantriIds([]);
    setSearch("");
    setJenis('mengaji');
    setCapaian("");
    setCatatanGuru("");
    setTanggal(new Date());
  };

  const headerHalaqohText =
    halaqohList.length === 0
      ? "Belum Ada"
      : halaqohList.length === 1
        ? halaqohList[0].namaHalaqoh
        : `${halaqohList.length} Halaqah (${halaqohList.map((h) => h.namaHalaqoh).join(", ")})`;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-emerald-700 text-white shadow-md sticky top-0 z-40">
        <div className="max-w-4xl mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => router.push(`${basePath}/portal-guru`)} className="p-2 bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors shrink-0">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-bold text-lg md:text-xl">Mutabaah Santri</h1>
              <p className="text-emerald-100 text-xs md:text-sm truncate">Halaqah: {headerHalaqohText}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="p-2 bg-emerald-800/50 hover:bg-emerald-800 rounded-lg text-emerald-100 transition-colors shrink-0">
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4 py-6 space-y-6">
        {/* Navigation Tabs */}
        <div className="flex gap-2 p-1 bg-white rounded-xl shadow-sm overflow-x-auto">
          <button
            onClick={() => {
              setActiveTab('input');
              if (!editId) resetForm();
            }}
            className={`flex-1 py-2 px-4 rounded-lg font-medium text-sm whitespace-nowrap transition-colors ${
              activeTab === 'input' ? 'bg-emerald-50 text-emerald-700' : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <Plus className="w-4 h-4 inline mr-2" /> {editId ? 'Edit Setoran' : 'Input Setoran'}
          </button>
          <button
            onClick={() => {
              setActiveTab('riwayat');
              resetForm();
            }}
            className={`flex-1 py-2 px-4 rounded-lg font-medium text-sm whitespace-nowrap transition-colors ${
              activeTab === 'riwayat' ? 'bg-emerald-50 text-emerald-700' : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <Clock className="w-4 h-4 inline mr-2" /> Riwayat Input
          </button>
        </div>

        {activeTab === 'input' && (
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 space-y-5">
            <div className="flex justify-between items-center">
              <h2 className="font-bold text-slate-800 text-lg flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-emerald-600" />
                {editId ? 'Edit Setoran Santri' : 'Catat Setoran Baru'}
              </h2>
              {editId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-rose-500 hover:text-rose-700 font-medium bg-rose-50 px-3 py-1.5 rounded-lg"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal</label>
                <DatePicker date={tanggal} setDate={setTanggal} placeholder="DD/MM/YYYY" />
              </div>

              {editId ? (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Santri</label>
                  <div className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800">
                    {editSantriNama}
                  </div>
                </div>
              ) : (
                <>
                  {/* Langkah 1: Pilih Halaqah (tampil jika guru mengajar >= 2 halaqah) */}
                  {hasMultipleHalaqoh && (
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-emerald-600" />
                        1. Pilih Halaqah
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {halaqohList.map((h) => {
                          const isSelected = selectedHalaqohId === h.id;
                          return (
                            <button
                              key={h.id}
                              type="button"
                              onClick={() => handleChangeHalaqoh(h.id)}
                              className={`text-left px-4 py-2.5 rounded-xl border transition-all flex items-center justify-between ${
                                isSelected
                                  ? 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-500'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span className="font-semibold text-sm truncate">{h.namaHalaqoh}</span>
                              <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ml-2 ${
                                isSelected ? 'bg-emerald-200/70 text-emerald-800' : 'bg-slate-100 text-slate-500'
                              }`}>
                                {h.jumlahSantri} santri
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Langkah 2: Multi-select Santri */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="block text-sm font-medium text-slate-700">
                        {hasMultipleHalaqoh ? '2. Pilih Santri (bisa lebih dari 1)' : 'Pilih Santri (bisa lebih dari 1)'}
                      </label>
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                        selectedSantriIds.length > 0
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}>
                        {selectedSantriIds.length} santri dipilih
                      </span>
                    </div>

                    {hasMultipleHalaqoh && !selectedHalaqohId ? (
                      <div className="p-6 text-center text-sm text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl">
                        Pilih halaqah terlebih dahulu untuk menampilkan daftar santri.
                      </div>
                    ) : santriInSelectedHalaqoh.length === 0 ? (
                      <div className="p-6 text-center text-sm text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl">
                        Belum ada santri aktif pada halaqah ini.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
                        {/* Search + Quick Actions */}
                        <div className="p-2.5 bg-white border-b border-slate-200 flex flex-col sm:flex-row gap-2">
                          <div className="relative flex-1">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={search}
                              onChange={(e) => setSearch(e.target.value)}
                              placeholder="Cari nama atau NIS..."
                              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={handleSelectAllFiltered}
                              className="px-2.5 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg border border-emerald-200 transition-colors"
                            >
                              Pilih Semua
                            </button>
                            <button
                              type="button"
                              onClick={handleClearSelection}
                              disabled={selectedSantriIds.length === 0}
                              className="px-2.5 py-1.5 text-xs font-medium bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-40"
                            >
                              Reset
                            </button>
                          </div>
                        </div>

                        {/* Checklist */}
                        <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 bg-white">
                          {filteredSantri.length === 0 ? (
                            <div className="p-4 text-center text-xs text-slate-400">
                              Santri tidak ditemukan.
                            </div>
                          ) : (
                            filteredSantri.map((s) => {
                              const checked = selectedSantriIds.includes(s.id);
                              const lastSetoran = latestCapaianMap.get(s.id);
                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => toggleSantriSelection(s.id)}
                                  className={`w-full px-3.5 py-2.5 text-left flex items-start gap-3 transition-colors ${
                                    checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                                  }`}
                                >
                                  {checked ? (
                                    <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                                  ) : (
                                    <Square className="w-5 h-5 text-slate-300 shrink-0 mt-0.5" />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className={`text-sm font-semibold truncate ${checked ? 'text-emerald-900' : 'text-slate-800'}`}>
                                        {s.namaLengkap}
                                      </span>
                                      <span className="text-[11px] text-slate-400 shrink-0">{s.nomorInduk}</span>
                                    </div>
                                    {lastSetoran && (
                                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                        Terakhir ({lastSetoran.jenis}): {lastSetoran.capaian}
                                      </p>
                                    )}
                                  </div>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-500">
                      Centang beberapa santri sekaligus jika capaian dan catatannya sama.
                    </p>
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Jenis Setoran</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={jenis === 'mengaji'} onChange={() => setJenis('mengaji')} className="w-4 h-4 text-emerald-600 focus:ring-emerald-500" />
                    <span>Mengaji (Tilawah)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={jenis === 'hafalan'} onChange={() => setJenis('hafalan')} className="w-4 h-4 text-emerald-600 focus:ring-emerald-500" />
                    <span>Hafalan (Tahfidz)</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Capaian / Batasan</label>
                <textarea
                  value={capaian}
                  onChange={(e) => setCapaian(e.target.value)}
                  placeholder="Cth: Iqro 4 Hal 12-15 / Surah An-Naba Ayat 1-15"
                  className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none min-h-[100px]"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Catatan Guru (Opsional)</label>
                <textarea
                  value={catatanGuru}
                  onChange={(e) => setCatatanGuru(e.target.value)}
                  placeholder="Cth: Tajwid perlu diperbaiki, hafalan lancar."
                  className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none min-h-[80px]"
                />
              </div>

              <button
                type="submit"
                disabled={loading || (!editId && selectedSantriIds.length === 0)}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {loading
                  ? 'Menyimpan...'
                  : editId
                    ? 'Simpan Perubahan'
                    : `Simpan Setoran${selectedSantriIds.length > 0 ? ` (${selectedSantriIds.length} Santri)` : ''}`}
              </button>
            </div>
          </form>
        )}

        {activeTab === 'riwayat' && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden relative">
            <DataTable
              columns={getMutabaahRiwayatColumns(handleEdit, handleDelete)}
              data={riwayat}
              searchKey="namaSantri"
            />
          </div>
        )}
      </main>
    </div>
  );
}
