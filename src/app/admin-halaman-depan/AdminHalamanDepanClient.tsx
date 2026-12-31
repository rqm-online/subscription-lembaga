"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  LayoutTemplate,
  Loader2,
  Monitor,
  RotateCcw,
  Save,
  Smartphone,
  Wand2,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  DEFAULT_HOME_CONFIG,
  HOME_CONTENT_PRESETS,
  HOME_SECTION_LABELS,
  HOME_TEMPLATES,
  type HomePageConfig,
  type HomeSectionKey,
} from "@/lib/home-config";
import type { HomeProfilInfo } from "@/components/home/home-shared";
import { HomePageRenderer } from "@/components/home/HomePageRenderer";
import { saveHomePageConfig } from "./actions";
import { HomeTemplateThumbnail } from "./HomeTemplateThumbnails";
import {
  HeroEditorTab,
  KbmMateriAlurTab,
  SambutanPilarKontakTab,
} from "./HomeContentEditors";

type EditorTab = "layout" | "hero" | "sambutan" | "kbm";

interface AdminHalamanDepanClientProps {
  initialConfig: HomePageConfig;
  profil: HomeProfilInfo;
}

export function AdminHalamanDepanClient({
  initialConfig,
  profil,
}: AdminHalamanDepanClientProps) {
  const router = useRouter();
  const [config, setConfig] = useState<HomePageConfig>(initialConfig);
  const [savedConfig, setSavedConfig] = useState<HomePageConfig>(initialConfig);
  const [activeTab, setActiveTab] = useState<EditorTab>("layout");
  const [selectedPresetId, setSelectedPresetId] = useState<string>(HOME_CONTENT_PRESETS[0].id);
  const [isSaving, setIsSaving] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(config) !== JSON.stringify(savedConfig),
    [config, savedConfig]
  );

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await saveHomePageConfig(config);
      if (res.success && res.config) {
        setConfig(res.config);
        setSavedConfig(res.config);
        router.refresh();
        toast.success("Halaman Depan berhasil diaktifkan secara permanen!");
      } else {
        toast.error(res.message || "Gagal menyimpan Halaman Depan.");
      }
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan Halaman Depan.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleGeneratePreset = () => {
    const preset = HOME_CONTENT_PRESETS.find((p) => p.id === selectedPresetId);
    if (!preset) return;
    setConfig((prev) => preset.build(prev));
    toast.success(`Konten "${preset.label}" berhasil di-generate. Silakan Preview atau Aktifkan!`);
  };

  const handleResetDefault = () => {
    setConfig(structuredClone(DEFAULT_HOME_CONFIG));
    toast.success("Dikembalikan ke pengaturan bawaan (klik Aktifkan & Simpan untuk menerapkan).");
  };

  const toggleSection = (key: HomeSectionKey) => {
    setConfig((prev) => ({
      ...prev,
      sectionsVisible: {
        ...prev.sectionsVisible,
        [key]: !prev.sectionsVisible[key],
      },
    }));
  };

  const moveSection = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= config.sectionOrder.length) return;
    setConfig((prev) => {
      const nextOrder = [...prev.sectionOrder];
      const [moved] = nextOrder.splice(index, 1);
      nextOrder.splice(targetIndex, 0, moved);
      return { ...prev, sectionOrder: nextOrder };
    });
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Header & Aksi Utama */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <LayoutTemplate className="w-6 h-6 text-emerald-600" />
              <span>Pengaturan Halaman Depan (Home)</span>
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                hasUnsavedChanges
                  ? "bg-amber-100 text-amber-800"
                  : "bg-green-100 text-green-700"
              }`}
            >
              {hasUnsavedChanges ? "Perubahan belum diaktifkan" : "Aktif di Halaman Utama"}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Pilih template tata letak, nyalakan/sembunyikan Hero &amp; section, generate isi konten, lalu pratinjau sebelum mengaktifkan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefault}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPreviewOpen(true)}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 transition-colors"
          >
            <Eye className="w-4 h-4 text-emerald-600" />
            <span>Preview Langsung</span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm transition-colors disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{isSaving ? "Menyimpan..." : "Aktifkan & Simpan"}</span>
          </button>
        </div>
      </div>

      {/* Generator Konten Otomatis */}
      <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-600 text-white shrink-0">
            <Wand2 className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">Generate Konten &amp; Struktur Otomatis</p>
            <p className="text-xs text-slate-600">
              Pilih preset agar template &amp; teks langsung terisi rapi, lalu sesuaikan seperlunya.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <select
            value={selectedPresetId}
            onChange={(e) => setSelectedPresetId(e.target.value)}
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800"
          >
            {HOME_CONTENT_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleGeneratePreset}
            className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Generate Konten</span>
          </button>
        </div>
      </div>

      {/* Navigasi Tab Editor */}
      <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-xl">
        {(
          [
            { id: "layout", label: "1. Template & Bagian" },
            { id: "hero", label: "2. Hero & Statistik" },
            { id: "sambutan", label: "3. Sambutan, Pilar & Kontak" },
            { id: "kbm", label: "4. Jadwal, Materi & Alur" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 min-w-[160px] py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
              activeTab === tab.id
                ? "bg-white text-emerald-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Isi Tab */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs">
        {activeTab === "layout" && (
          <div className="space-y-8">
            {/* Pilihan 5 Template */}
            <div className="space-y-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Pilih Template Tata Letak</h2>
                <p className="text-xs text-slate-500">
                  Klik salah satu template lalu tekan <strong>Preview Langsung</strong> untuk melihat tampilan penuhnya.
                </p>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {HOME_TEMPLATES.map((tpl) => {
                  const isSelected = config.templateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, templateId: tpl.id }))}
                      className={`text-left rounded-2xl border p-3.5 transition-all flex flex-col gap-3 ${
                        isSelected
                          ? "border-emerald-600 ring-2 ring-emerald-500/20 bg-emerald-50/40"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs"
                      }`}
                    >
                      <HomeTemplateThumbnail templateId={tpl.id} />
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-slate-900">{tpl.name}</span>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                              <Check className="w-3 h-3" /> Dipilih
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-semibold text-emerald-700">{tpl.reference}</p>
                        <p className="text-xs text-slate-500 leading-relaxed">{tpl.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pengaturan Tampil / Sembunyi & Urutan Section */}
            <div className="space-y-3 pt-4 border-t border-slate-200">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Pengaturan Bagian Halaman (Tampil / Sembunyikan &amp; Urutan)
                </h2>
                <p className="text-xs text-slate-500">
                  Anda dapat mematikan Hero Banner atau bagian lain, serta mengubah urutan tampilnya di halaman depan.
                </p>
              </div>

              <div className="space-y-2">
                {config.sectionOrder.map((key, index) => {
                  const meta = HOME_SECTION_LABELS[key];
                  const isVisible = config.sectionsVisible[key];
                  return (
                    <div
                      key={key}
                      className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        isVisible
                          ? "bg-white border-slate-200"
                          : "bg-slate-50 border-slate-200/70 opacity-75"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                          {index + 1}
                        </span>
                        <div>
                          <p className="text-sm font-bold text-slate-900">{meta.label}</p>
                          <p className="text-xs text-slate-500">{meta.desc}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => moveSection(index, -1)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-35"
                          title="Geser ke atas"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={index === config.sectionOrder.length - 1}
                          onClick={() => moveSection(index, 1)}
                          className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-35"
                          title="Geser ke bawah"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleSection(key)}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors border ${
                            isVisible
                              ? "bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700"
                              : "bg-slate-200 text-slate-700 border-slate-300 hover:bg-slate-300"
                          }`}
                        >
                          {isVisible ? "Tampil" : "Disembunyikan"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === "hero" && <HeroEditorTab config={config} onChange={setConfig} />}
        {activeTab === "sambutan" && (
          <SambutanPilarKontakTab config={config} onChange={setConfig} />
        )}
        {activeTab === "kbm" && <KbmMateriAlurTab config={config} onChange={setConfig} />}
      </div>

      {/* Modal Preview Langsung */}
      {isPreviewOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-xs flex flex-col">
          <div className="h-14 bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between gap-3 text-white shrink-0">
            <div className="flex items-center gap-3">
              <span className="text-sm font-bold">
                Preview Halaman Depan —{" "}
                {HOME_TEMPLATES.find((t) => t.id === config.templateId)?.name}
              </span>
              <div className="hidden sm:flex items-center bg-slate-800 p-1 rounded-lg gap-1">
                <button
                  type="button"
                  onClick={() => setPreviewDevice("desktop")}
                  className={`px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1 ${
                    previewDevice === "desktop" ? "bg-emerald-600 text-white" : "text-slate-300"
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" /> Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice("mobile")}
                  className={`px-2.5 py-1 rounded text-xs font-medium inline-flex items-center gap-1 ${
                    previewDevice === "mobile" ? "bg-emerald-600 text-white" : "text-slate-300"
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" /> HP
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={async () => {
                  await handleSave();
                  setIsPreviewOpen(false);
                }}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Aktifkan &amp; Simpan</span>
              </button>
              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white"
                title="Tutup Preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 sm:p-6 flex justify-center">
            <div
              className={`bg-white rounded-xl overflow-y-auto shadow-2xl border border-slate-700 transition-all ${
                previewDevice === "mobile" ? "w-[390px] max-w-full" : "w-full max-w-7xl"
              }`}
            >
              <HomePageRenderer config={config} profil={profil} isPreview />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
