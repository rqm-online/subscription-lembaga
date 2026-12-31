"use client";

import { useState, useEffect, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Plus, Trash2, CalendarIcon, MoonStar, Power, Save, Users, Globe, PauseCircle } from "lucide-react";
import toast from "react-hot-toast";
import { showConfirm } from "@/lib/sweetalert";
import { getWibDateParts, formatDateID, formatTimeID } from "@/lib/date";
import {
  getHariAktifList,
  toggleHariAktif,
  getHariLiburList,
  addHariLibur,
  deleteHariLibur,
  toggleHariLibur,
  getHalaqohOptionsForLibur,
  getPengaturanSleep,
  updatePengaturanSleep,
} from "./actions";

interface HariAktifItem {
  id: string;
  hari: string;
  isAktif: boolean | null;
}

interface HariLiburItem {
  id: string;
  tanggal: string;
  tanggalSelesai: string | null;
  idHalaqoh: string | null;
  namaHalaqoh: string | null;
  keterangan: string;
  isAktif: boolean | null;
}

interface HalaqohOption {
  id: string;
  namaHalaqoh: string;
}

function maskTanggalInput(raw: string): string {
  let val = raw.replace(/\D/g, "");
  if (val.length > 2) val = val.slice(0, 2) + "/" + val.slice(2);
  if (val.length > 5) val = val.slice(0, 5) + "/" + val.slice(5);
  if (val.length > 10) val = val.slice(0, 10);
  return val;
}

function maskJamInput(raw: string): string {
  let val = raw.replace(/\D/g, "");
  if (val.length > 2) val = val.slice(0, 2) + ":" + val.slice(2);
  if (val.length > 5) val = val.slice(0, 5);
  return val;
}

function ddmmyyyyToDb(ddmmyyyy: string): string | null {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(ddmmyyyy)) return null;
  const [dd, mm, yyyy] = ddmmyyyy.split("/");
  const d = Number(dd);
  const m = Number(mm);
  const y = Number(yyyy);
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000) return null;
  return `${yyyy}-${mm}-${dd}`;
}

function dbToDdmmyyyy(isoDate: string): string {
  if (!isoDate) return "";
  return isoDate.includes("-") ? isoDate.split("-").reverse().join("/") : isoDate;
}

function isValidHhmm(val: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(val)) return false;
  const [h, m] = val.split(":").map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

function isoToWibInputs(iso: string | null): { tanggal: string; jam: string } {
  if (!iso) return { tanggal: "", jam: "" };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { tanggal: "", jam: "" };
  return {
    tanggal: formatDateID(d),
    jam: formatTimeID(d),
  };
}

export function HariAktifLiburManager() {
  const [loading, setLoading] = useState(true);
  const [hariAktif, setHariAktif] = useState<HariAktifItem[]>([]);
  const [hariLibur, setHariLibur] = useState<HariLiburItem[]>([]);
  const [halaqohOptions, setHalaqohOptions] = useState<HalaqohOption[]>([]);

  // Form Libur Insidental (Global / Per Halaqah)
  const [formLibur, setFormLibur] = useState({
    tanggal: "",
    tanggalSelesai: "",
    idHalaqoh: "",
    keterangan: "",
    arsipkanAlpa: true,
  });
  const [savingLibur, setSavingLibur] = useState(false);

  // State Mode Sleep / Libur Semester
  const [sleepId, setSleepId] = useState("");
  const [isSleepAktif, setIsSleepAktif] = useState(false);
  const [sleepTanggalMulai, setSleepTanggalMulai] = useState("");
  const [sleepJamMulai, setSleepJamMulai] = useState("00:00");
  const [sleepTanggalSelesai, setSleepTanggalSelesai] = useState("");
  const [sleepJamSelesai, setSleepJamSelesai] = useState("23:59");
  const [sleepKeterangan, setSleepKeterangan] = useState("Libur Semester");
  const [sleepTermasukGuru, setSleepTermasukGuru] = useState(true);
  const [sleepArsipkanAlpa, setSleepArsipkanAlpa] = useState(true);
  const [savingSleep, setSavingSleep] = useState(false);
  const [savedSleepMulaiIso, setSavedSleepMulaiIso] = useState<string | null>(null);
  const [savedSleepSelesaiIso, setSavedSleepSelesaiIso] = useState<string | null>(null);
  const [savedSleepAktif, setSavedSleepAktif] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [aktifRes, liburRes, halaqohRes, sleepRes] = await Promise.all([
        getHariAktifList(),
        getHariLiburList(),
        getHalaqohOptionsForLibur(),
        getPengaturanSleep(),
      ]);

      const order = ["senin", "selasa", "rabu", "kamis", "jumat", "sabtu", "minggu"];
      const sortedAktif = [...aktifRes].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

      setHariAktif(sortedAktif);
      setHariLibur(liburRes);
      setHalaqohOptions(halaqohRes);

      setSleepId(sleepRes.id);
      setIsSleepAktif(sleepRes.isSleepAktif);
      setSavedSleepAktif(sleepRes.isSleepAktif);
      setSavedSleepMulaiIso(sleepRes.sleepMulaiIso);
      setSavedSleepSelesaiIso(sleepRes.sleepSelesaiIso);
      setSleepKeterangan(sleepRes.sleepKeterangan || "Libur Semester");
      setSleepTermasukGuru(sleepRes.sleepTermasukGuru);

      const todayParts = getWibDateParts(new Date());
      const defaultTanggal = `${String(todayParts.day).padStart(2, "0")}/${String(todayParts.month).padStart(2, "0")}/${todayParts.year}`;
      const mulai = isoToWibInputs(sleepRes.sleepMulaiIso);
      const selesai = isoToWibInputs(sleepRes.sleepSelesaiIso);
      setSleepTanggalMulai(mulai.tanggal || defaultTanggal);
      setSleepJamMulai(mulai.jam || "00:00");
      setSleepTanggalSelesai(selesai.tanggal || defaultTanggal);
      setSleepJamSelesai(selesai.jam || "23:59");
    } catch {
      toast.error("Gagal memuat pengaturan hari & libur");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const sleepStatusBadge = useMemo(() => {
    if (!savedSleepAktif || !savedSleepMulaiIso || !savedSleepSelesaiIso) {
      return { label: "Nonaktif", className: "bg-slate-100 text-slate-600 border-slate-200", isSleepingNow: false };
    }
    const nowMs = Date.now();
    const startMs = new Date(savedSleepMulaiIso).getTime();
    const endMs = new Date(savedSleepSelesaiIso).getTime();
    if (nowMs >= startMs && nowMs <= endMs) {
      return { label: "Sedang Libur (Sleep Aktif)", className: "bg-amber-100 text-amber-800 border-amber-300", isSleepingNow: true };
    }
    if (nowMs < startMs) {
      return { label: "Terjadwal", className: "bg-blue-100 text-blue-800 border-blue-200", isSleepingNow: false };
    }
    return { label: "Periode Berakhir", className: "bg-emerald-100 text-emerald-800 border-emerald-200", isSleepingNow: false };
  }, [savedSleepAktif, savedSleepMulaiIso, savedSleepSelesaiIso]);

  const isCurrentlySleeping = sleepStatusBadge.isSleepingNow;
  const sleepSelesaiLabel = useMemo(() => {
    if (!savedSleepSelesaiIso) return "";
    const d = new Date(savedSleepSelesaiIso);
    return Number.isNaN(d.getTime()) ? "" : `${formatDateID(d)} ${formatTimeID(d)} WIB`;
  }, [savedSleepSelesaiIso]);

  const handleToggleAktif = async (id: string, current: boolean) => {
    toast.promise(toggleHariAktif(id, !current), {
      loading: "Menyimpan...",
      success: "Berhasil diubah",
      error: "Gagal mengubah",
    });
    setHariAktif((prev) => prev.map((h) => (h.id === id ? { ...h, isAktif: !current } : h)));
  };

  const handleToggleLibur = async (id: string, current: boolean) => {
    toast.promise(toggleHariLibur(id, !current), {
      loading: "Menyimpan...",
      success: "Berhasil diubah",
      error: "Gagal mengubah",
    });
    setHariLibur((prev) => prev.map((h) => (h.id === id ? { ...h, isAktif: !current } : h)));
  };

  const handleDeleteLibur = async (id: string) => {
    const confirmed = await showConfirm(
      "Hapus Hari Libur?",
      "Apakah Anda yakin ingin menghapus aturan hari libur ini?",
      "Hapus",
      true
    );
    if (!confirmed) return;
    await deleteHariLibur(id);
    toast.success("Dihapus");
    loadData();
  };

  const handleSaveSleep = async (overrideActive?: boolean) => {
    const targetAktif = overrideActive !== undefined ? overrideActive : isSleepAktif;
    let sleepMulaiWibIso: string | null = null;
    let sleepSelesaiWibIso: string | null = null;

    if (targetAktif || (sleepTanggalMulai && sleepTanggalSelesai)) {
      const startDb = ddmmyyyyToDb(sleepTanggalMulai);
      const endDb = ddmmyyyyToDb(sleepTanggalSelesai);
      if (targetAktif && (!startDb || !endDb)) {
        return toast.error("Format tanggal harus DD/MM/YYYY");
      }
      if (targetAktif && (!isValidHhmm(sleepJamMulai) || !isValidHhmm(sleepJamSelesai))) {
        return toast.error("Format jam harus HH:mm (24 jam)");
      }
      if (startDb && isValidHhmm(sleepJamMulai)) {
        sleepMulaiWibIso = `${startDb}T${sleepJamMulai}:00+07:00`;
      }
      if (endDb && isValidHhmm(sleepJamSelesai)) {
        sleepSelesaiWibIso = `${endDb}T${sleepJamSelesai}:59+07:00`;
      }
    }

    setSavingSleep(true);
    try {
      const res = await updatePengaturanSleep({
        id: sleepId || undefined,
        isSleepAktif: targetAktif,
        sleepMulaiWibIso,
        sleepSelesaiWibIso,
        sleepKeterangan,
        sleepTermasukGuru,
        arsipkanAlpa: targetAktif ? sleepArsipkanAlpa : false,
      });

      if (!res.success) {
        toast.error(res.message || "Gagal menyimpan Mode Sleep");
        return;
      }

      setIsSleepAktif(targetAktif);
      setSavedSleepAktif(targetAktif);
      setSavedSleepMulaiIso(sleepMulaiWibIso ? new Date(sleepMulaiWibIso).toISOString() : null);
      setSavedSleepSelesaiIso(sleepSelesaiWibIso ? new Date(sleepSelesaiWibIso).toISOString() : null);

      const archivedInfo =
        res.archivedCount && res.archivedCount > 0
          ? ` (${res.archivedCount} alpa otomatis disembunyikan)`
          : "";
      toast.success(
        targetAktif
          ? `Mode Libur / Sleep diaktifkan${archivedInfo}`
          : "Mode Libur / Sleep dinonaktifkan. KBM kembali aktif."
      );
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan Mode Sleep");
    } finally {
      setSavingSleep(false);
    }
  };

  const handleAddLibur = async (e: React.FormEvent) => {
    e.preventDefault();
    const startDb = ddmmyyyyToDb(formLibur.tanggal);
    if (!startDb) {
      return toast.error("Format tanggal mulai harus DD/MM/YYYY");
    }

    let endDb: string | null = null;
    if (formLibur.tanggalSelesai.trim() !== "") {
      endDb = ddmmyyyyToDb(formLibur.tanggalSelesai);
      if (!endDb) {
        return toast.error("Format tanggal selesai harus DD/MM/YYYY");
      }
      if (endDb < startDb) {
        return toast.error("Tanggal selesai tidak boleh sebelum tanggal mulai");
      }
    }

    setSavingLibur(true);
    try {
      const res = await addHariLibur({
        tanggal: startDb,
        tanggalSelesai: endDb,
        idHalaqoh: formLibur.idHalaqoh || null,
        keterangan: formLibur.keterangan,
        arsipkanAlpa: formLibur.arsipkanAlpa,
      });
      setFormLibur({
        tanggal: "",
        tanggalSelesai: "",
        idHalaqoh: "",
        keterangan: "",
        arsipkanAlpa: true,
      });
      const archivedInfo =
        res.archivedCount && res.archivedCount > 0
          ? ` (${res.archivedCount} alpa otomatis disembunyikan)`
          : "";
      toast.success(`Hari libur ditambahkan${archivedInfo}`);
      loadData();
    } catch {
      toast.error("Gagal menambahkan hari libur");
    } finally {
      setSavingLibur(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex justify-center p-8">
          <Loader2 className="h-8 w-8 animate-spin" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300 slide-in-from-bottom-2">
      {/* 1. MODE SLEEP / LIBUR SEMESTER (GLOBAL) */}
      <Card className={savedSleepAktif ? "border-amber-300 shadow-sm" : ""}>
        <CardHeader className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <MoonStar className={`h-5 w-5 ${savedSleepAktif ? "text-amber-600" : "text-slate-500"}`} />
              <CardTitle>Mode Sleep / Libur Semester (Global)</CardTitle>
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${sleepStatusBadge.className}`}>
                {sleepStatusBadge.label}
              </span>
            </div>
            <CardDescription>
              Nonaktifkan sementara absensi, izin ortu, dan notifikasi otomatis pada rentang tanggal &amp; jam tertentu (WIB).
              Admin, keuangan, dan mutabaah mandiri liburan tetap berjalan normal.
            </CardDescription>
          </div>
          <Button
            type="button"
            disabled={savingSleep}
            variant={isSleepAktif ? "destructive" : "default"}
            onClick={() => handleSaveSleep(!isSleepAktif)}
            className={!isSleepAktif ? "bg-amber-600 hover:bg-amber-700 text-white shrink-0" : "shrink-0"}
          >
            {savingSleep ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Power className="h-4 w-4 mr-2" />}
            {isSleepAktif ? "Matikan Sleep (Aktifkan KBM)" : "Aktifkan Sleep"}
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-600 uppercase">Mulai Libur (WIB)</label>
              <div className="flex gap-2">
                <Input
                  type="text"
                  placeholder="DD/MM/YYYY"
                  value={sleepTanggalMulai}
                  onChange={(e) => setSleepTanggalMulai(maskTanggalInput(e.target.value))}
                  maxLength={10}
                  className="bg-white"
                />
                <Input
                  type="text"
                  placeholder="HH:mm"
                  value={sleepJamMulai}
                  onChange={(e) => setSleepJamMulai(maskJamInput(e.target.value))}
                  maxLength={5}
                  className="w-24 bg-white text-center font-mono"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-600 uppercase">Selesai Libur (WIB)</label>
              <div className="flex gap-2">
                <Input
                  type="text"
                  placeholder="DD/MM/YYYY"
                  value={sleepTanggalSelesai}
                  onChange={(e) => setSleepTanggalSelesai(maskTanggalInput(e.target.value))}
                  maxLength={10}
                  className="bg-white"
                />
                <Input
                  type="text"
                  placeholder="HH:mm"
                  value={sleepJamSelesai}
                  onChange={(e) => setSleepJamSelesai(maskJamInput(e.target.value))}
                  maxLength={5}
                  className="w-24 bg-white text-center font-mono"
                />
              </div>
            </div>

            <div className="md:col-span-2 space-y-2">
              <label className="text-xs font-semibold text-slate-600 uppercase">Keterangan Libur</label>
              <Input
                type="text"
                placeholder="Cth: Libur Semester Ganjil"
                value={sleepKeterangan}
                onChange={(e) => setSleepKeterangan(e.target.value)}
                className="bg-white"
              />
            </div>

            <div className="md:col-span-2 flex flex-col gap-2.5 pt-1">
              <label className="flex items-start gap-3 cursor-pointer text-sm">
                <input
                  type="checkbox"
                  checked={sleepTermasukGuru}
                  onChange={(e) => setSleepTermasukGuru(e.target.checked)}
                  className="mt-0.5 h-4 w-4 text-amber-600 rounded border-gray-300 focus:ring-amber-500"
                />
                <span>
                  <strong className="text-slate-800">Termasuk liburkan absensi Guru</strong>
                  <span className="block text-xs text-slate-500">
                    Jika dicentang, scan absen guru dan auto-hadir/pulang guru ikut berhenti. Jika tidak dicentang, hanya santri yang libur.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer text-sm">
                <input
                  type="checkbox"
                  checked={sleepArsipkanAlpa}
                  onChange={(e) => setSleepArsipkanAlpa(e.target.checked)}
                  className="mt-0.5 h-4 w-4 text-amber-600 rounded border-gray-300 focus:ring-amber-500"
                />
                <span>
                  <strong className="text-slate-800">Sembunyikan catatan Alpa otomatis pada rentang ini</strong>
                  <span className="block text-xs text-slate-500">
                    Aman (diarsipkan, bukan dihapus permanen). Berguna bila tanggal mulai libur termasuk kemarin yang sudah terlanjur tercatat Alpa otomatis.
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Setelah melewati waktu selesai (mis. <span className="font-mono">10/01/2027 23:59</span>), sistem KBM &amp; laporan akan otomatis aktif kembali di tanggal berikutnya.
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={savingSleep}
              onClick={() => handleSaveSleep()}
              className="shrink-0"
            >
              {savingSleep ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
              Simpan Jadwal Sleep
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 2. PENGATURAN HARI AKTIF */}
      <Card className={isCurrentlySleeping ? "border-slate-200 bg-slate-50/60" : ""}>
        <CardHeader>
          <div className="flex items-center gap-2 flex-wrap">
            <CardTitle className={isCurrentlySleeping ? "text-slate-500" : ""}>Pengaturan Hari Aktif</CardTitle>
            {isCurrentlySleeping && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                <PauseCircle className="h-3.5 w-3.5" />
                Dijeda Sementara (Mode Sleep)
              </span>
            )}
          </div>
          <CardDescription>
            {isCurrentlySleeping
              ? `Sementara dinonaktifkan karena Mode Sleep aktif${sleepSelesaiLabel ? ` s.d. ${sleepSelesaiLabel}` : ""}. Pengaturan hari aktif Anda tetap tersimpan dan otomatis berlaku kembali saat KBM aktif.`
              : "Pilih hari apa saja yang diberlakukan absensi reguler."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className={`grid grid-cols-2 md:grid-cols-4 gap-4 transition-opacity ${isCurrentlySleeping ? "opacity-45 pointer-events-none select-none" : ""}`}>
            {hariAktif.map((h) => (
              <label
                key={h.id}
                className={`flex items-center space-x-3 p-3 rounded-lg border transition-colors ${
                  isCurrentlySleeping
                    ? "border-slate-200 bg-slate-100 cursor-not-allowed"
                    : h.isAktif
                      ? "border-emerald-500 bg-emerald-50/50 cursor-pointer"
                      : "border-slate-200 bg-slate-50 cursor-pointer"
                }`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(h.isAktif)}
                  disabled={isCurrentlySleeping}
                  onChange={() => handleToggleAktif(h.id, Boolean(h.isAktif))}
                  className="h-5 w-5 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 disabled:cursor-not-allowed"
                />
                <span className={`font-medium ${!isCurrentlySleeping && h.isAktif ? "text-emerald-900" : "text-slate-500 line-through"}`}>
                  {h.hari}
                </span>
              </label>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 3. PENGATURAN HARI LIBUR INSIDENTAL (GLOBAL / PER HALAQAH) */}
      <Card className={isCurrentlySleeping ? "border-slate-200 bg-slate-50/60" : ""}>
        <CardHeader>
          <div className="flex items-center gap-2 flex-wrap">
            <CardTitle className={isCurrentlySleeping ? "text-slate-500" : ""}>
              Pengaturan Hari Libur Insidental (Global / Per Halaqah)
            </CardTitle>
            {isCurrentlySleeping && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                <PauseCircle className="h-3.5 w-3.5" />
                Dijeda Sementara (Mode Sleep)
              </span>
            )}
          </div>
          <CardDescription>
            {isCurrentlySleeping
              ? `Sementara dinonaktifkan karena Mode Sleep aktif${sleepSelesaiLabel ? ` s.d. ${sleepSelesaiLabel}` : ""}. Semua daftar libur insidental tetap tersimpan dan otomatis aktif kembali setelah Mode Sleep selesai.`
              : "Tambahkan tanggal libur khusus untuk semua halaqah atau hanya halaqah tertentu saja. Berlaku ke pencatatan, notifikasi WA, izin ortu, dan laporan."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className={`transition-opacity ${isCurrentlySleeping ? "opacity-45 pointer-events-none select-none" : ""}`}>
          <form onSubmit={handleAddLibur} className="space-y-4 mb-6 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600 uppercase">Tanggal Mulai</label>
                <Input
                  type="text"
                  placeholder="DD/MM/YYYY"
                  required
                  disabled={isCurrentlySleeping}
                  value={formLibur.tanggal}
                  onChange={(e) => setFormLibur({ ...formLibur, tanggal: maskTanggalInput(e.target.value) })}
                  maxLength={10}
                  className="bg-white mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 uppercase">Tanggal Selesai (Opsional)</label>
                <Input
                  type="text"
                  placeholder="DD/MM/YYYY"
                  disabled={isCurrentlySleeping}
                  value={formLibur.tanggalSelesai}
                  onChange={(e) => setFormLibur({ ...formLibur, tanggalSelesai: maskTanggalInput(e.target.value) })}
                  maxLength={10}
                  className="bg-white mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 uppercase">Berlaku Untuk</label>
                <select
                  disabled={isCurrentlySleeping}
                  value={formLibur.idHalaqoh}
                  onChange={(e) => setFormLibur({ ...formLibur, idHalaqoh: e.target.value })}
                  className="w-full h-9 mt-1 px-3 rounded-md border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:cursor-not-allowed"
                >
                  <option value="">Semua Halaqah (Global)</option>
                  {halaqohOptions.map((h) => (
                    <option key={h.id} value={h.id}>
                      Khusus {h.namaHalaqoh}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 uppercase">Keterangan</label>
                <Input
                  type="text"
                  placeholder="Cth: Ustadz berhalangan"
                  required
                  disabled={isCurrentlySleeping}
                  value={formLibur.keterangan}
                  onChange={(e) => setFormLibur({ ...formLibur, keterangan: e.target.value })}
                  className="bg-white mt-1"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-600">
                <input
                  type="checkbox"
                  disabled={isCurrentlySleeping}
                  checked={formLibur.arsipkanAlpa}
                  onChange={(e) => setFormLibur({ ...formLibur, arsipkanAlpa: e.target.checked })}
                  className="h-4 w-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500"
                />
                <span>Sembunyikan catatan Alpa otomatis sistem yang sudah terlanjur tercatat pada tanggal ini</span>
              </label>

              <Button type="submit" disabled={savingLibur || isCurrentlySleeping} className="shrink-0">
                {savingLibur ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}
                Tambah Libur
              </Button>
            </div>
          </form>

          {hariLibur.length === 0 ? (
            <div className="text-center p-8 text-slate-500 border rounded-lg border-dashed">
              <CalendarIcon className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p>Belum ada daftar hari libur insidental.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {hariLibur.map((libur) => {
                const startDisp = dbToDdmmyyyy(libur.tanggal);
                const endDisp =
                  libur.tanggalSelesai && libur.tanggalSelesai !== libur.tanggal
                    ? dbToDdmmyyyy(libur.tanggalSelesai)
                    : null;
                const isPartial = Boolean(libur.idHalaqoh);

                return (
                  <div
                    key={libur.id}
                    className="flex items-center justify-between gap-3 p-3 border rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center space-x-4 min-w-0">
                      <input
                        type="checkbox"
                        checked={Boolean(libur.isAktif)}
                        disabled={isCurrentlySleeping}
                        onChange={() => handleToggleLibur(libur.id, Boolean(libur.isAktif))}
                        className="h-5 w-5 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500 shrink-0 disabled:cursor-not-allowed"
                      />
                      <div className={!libur.isAktif || isCurrentlySleeping ? "opacity-50 line-through min-w-0" : "min-w-0"}>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold">
                            {endDisp ? `${startDisp} – ${endDisp}` : startDisp}
                          </span>
                          {isPartial ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                              <Users className="h-3 w-3" />
                              {libur.namaHalaqoh || "Halaqah Khusus"}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <Globe className="h-3 w-3" />
                              Global
                            </span>
                          )}
                        </div>
                        <div className="text-sm text-slate-500 truncate">{libur.keterangan}</div>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isCurrentlySleeping}
                      onClick={() => handleDeleteLibur(libur.id)}
                      className="text-red-500 hover:text-red-700 hover:bg-red-50 shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
