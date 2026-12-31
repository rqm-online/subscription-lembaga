"use client";

import { useState } from "react";
import { Check, Loader2, Moon, Palette, RotateCcw, Sparkles, Sun } from "lucide-react";
import {
  DEFAULT_THEME_CONFIG,
  THEME_PRESETS,
  generateThemePalette,
  normalizeHexColor,
  parseThemeConfig,
  serializeThemeConfig,
  type ThemeMode,
} from "@/lib/theme";

interface ThemeSettingsSectionProps {
  value: string;
  savedValue?: string;
  onChange: (serialized: string) => void;
  onApply?: (serialized: string) => Promise<void> | void;
  isApplying?: boolean;
}

export function ThemeSettingsSection({
  value,
  savedValue,
  onChange,
  onApply,
  isApplying = false,
}: ThemeSettingsSectionProps) {
  const config = parseThemeConfig(value);
  const currentSerialized = serializeThemeConfig(config);
  const savedSerialized = serializeThemeConfig(parseThemeConfig(savedValue ?? value));
  const hasUnappliedChanges = savedValue !== undefined && currentSerialized !== savedSerialized;
  const [hexDraft, setHexDraft] = useState<string | null>(null);

  const displayedHex = hexDraft !== null ? hexDraft : config.accent.toUpperCase();
  const previewPalette = generateThemePalette(config.accent);
  const isDarkPreview = config.mode === "dark";

  const updateConfig = (nextMode: ThemeMode, nextAccent: string) => {
    setHexDraft(null);
    onChange(
      serializeThemeConfig({
        mode: nextMode,
        accent: normalizeHexColor(nextAccent),
      })
    );
  };

  const handleHexInputChange = (raw: string) => {
    const cleaned = raw.startsWith("#") ? `#${raw.slice(1).replace(/[^0-9a-fA-F]/g, "").slice(0, 6)}` : `#${raw.replace(/[^0-9a-fA-F]/g, "").slice(0, 6)}`;
    setHexDraft(cleaned.toUpperCase());
    if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
      onChange(
        serializeThemeConfig({
          mode: config.mode,
          accent: cleaned.toLowerCase(),
        })
      );
    }
  };

  const handleHexBlur = () => {
    setHexDraft(null);
  };

  return (
    <div className="rounded-xl border border-slate-200 p-4 sm:p-5 space-y-5 bg-slate-50/50">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Palette className="w-4 h-4 text-emerald-600" />
            Tema Warna & Tampilan Global (Permanen)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Berlaku seragam di seluruh web termasuk Portal Orang Tua &amp; Portal Guru (kecuali Scan QR tetap navy).
          </p>
        </div>

        <button
          type="button"
          onClick={() => updateConfig(DEFAULT_THEME_CONFIG.mode, DEFAULT_THEME_CONFIG.accent)}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Default
        </button>
      </div>

      {/* Pilihan Mode Terang / Gelap */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
          Mode Latar Tampilan
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => updateConfig("light", config.accent)}
            className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all ${
              config.mode === "light"
                ? "border-emerald-600 bg-white ring-2 ring-emerald-500/20 shadow-xs"
                : "border-slate-200 bg-white/70 hover:bg-white"
            }`}
          >
            <div className="p-2 rounded-lg bg-amber-50 text-amber-600 shrink-0">
              <Sun className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">Mode Terang</span>
                {config.mode === "light" && (
                  <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Mayoritas latar putih bersih dengan warna aksen pilihan.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => updateConfig("dark", config.accent)}
            className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all ${
              config.mode === "dark"
                ? "border-emerald-600 bg-white ring-2 ring-emerald-500/20 shadow-xs"
                : "border-slate-200 bg-white/70 hover:bg-white"
            }`}
          >
            <div className="p-2 rounded-lg bg-slate-800 text-slate-100 shrink-0">
              <Moon className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">Mode Gelap</span>
                {config.mode === "dark" && (
                  <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Latar gelap nyaman di mata dengan warna aksen pilihan.
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Pilihan Warna Aksen (Preset + Color Picker) */}
      <div className="space-y-3">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
          Warna Aksen Utama
        </label>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {THEME_PRESETS.map((preset) => {
            const isSelected = config.accent.toLowerCase() === preset.accent.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => updateConfig(config.mode, preset.accent)}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-medium transition-all ${
                  isSelected
                    ? "border-slate-900 bg-white shadow-xs font-semibold text-slate-900"
                    : "border-slate-200 bg-white/80 text-slate-700 hover:bg-white"
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full shrink-0 border border-black/10 flex items-center justify-center text-white"
                  style={{ backgroundColor: preset.accent }}
                >
                  {isSelected && <Check className="w-2.5 h-2.5" />}
                </span>
                <span className="truncate">{preset.name}</span>
              </button>
            );
          })}
        </div>

        {/* Custom Color Picker */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <label className="flex items-center gap-2.5 px-3 py-2 rounded-lg border border-slate-200 bg-white cursor-pointer hover:border-slate-300 transition-colors">
            <input
              type="color"
              value={config.accent}
              onChange={(e) => updateConfig(config.mode, e.target.value)}
              aria-label="Pilih warna bebas"
              className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
            />
            <span className="text-xs font-medium text-slate-700">Color Picker Bebas</span>
          </label>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Kode HEX:</span>
            <input
              type="text"
              value={displayedHex}
              onChange={(e) => handleHexInputChange(e.target.value)}
              onBlur={handleHexBlur}
              maxLength={7}
              placeholder="#059669"
              className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono uppercase text-slate-800"
            />
          </div>
        </div>
      </div>

      {/* Pratinjau Mini */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
            Pratinjau Tampilan
          </span>
          {savedValue !== undefined && (
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                hasUnappliedChanges
                  ? "bg-amber-100 text-amber-800"
                  : "bg-green-100 text-green-700"
              }`}
            >
              {hasUnappliedChanges ? "Belum diterapkan" : "Sedang aktif"}
            </span>
          )}
        </div>
        <div
          className="theme-preserve-light rounded-xl border overflow-hidden shadow-xs transition-colors"
          style={{
            backgroundColor: isDarkPreview ? "#090e1a" : "#ffffff",
            borderColor: isDarkPreview ? "#1f2937" : "#e2e8f0",
            color: isDarkPreview ? "#f1f5f9" : "#0f172a",
          }}
        >
          <div className="flex min-h-[112px]">
            {/* Mini Sidebar */}
            <div
              className="w-28 p-2.5 border-r flex flex-col gap-1.5 shrink-0"
              style={{
                backgroundColor: isDarkPreview ? "#0b1120" : "#ffffff",
                borderColor: isDarkPreview ? "#1e293b" : "#e2e8f0",
              }}
            >
              <div className="text-[10px] font-bold px-1.5 py-0.5 truncate opacity-80">
                Menu Admin
              </div>
              <div
                className="text-[10px] font-semibold px-2 py-1.5 rounded-md truncate"
                style={{
                  backgroundColor: previewPalette[600],
                  color: previewPalette.fg,
                }}
              >
                Dashboard
              </div>
              <div
                className="text-[10px] px-2 py-1 rounded-md truncate"
                style={{
                  color: isDarkPreview ? "#94a3b8" : "#64748b",
                }}
              >
                Data Santri
              </div>
            </div>

            {/* Mini Content */}
            <div className="flex-1 p-3 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold">Ringkasan Lembaga</div>
                  <div
                    className="text-[10px]"
                    style={{ color: isDarkPreview ? "#94a3b8" : "#64748b" }}
                  >
                    Portal Admin, Guru &amp; Wali Santri
                  </div>
                </div>
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: isDarkPreview
                      ? `color-mix(in srgb, ${previewPalette[500]} 22%, #111827)`
                      : previewPalette[50],
                    color: isDarkPreview ? previewPalette[300] : previewPalette[700],
                  }}
                >
                  Aktif
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className="px-3 py-1 rounded-lg text-[10px] font-semibold"
                  style={{
                    backgroundColor: previewPalette[600],
                    color: previewPalette.fg,
                  }}
                >
                  Tombol Utama
                </span>
                <span
                  className="px-3 py-1 rounded-lg text-[10px] font-medium border"
                  style={{
                    backgroundColor: isDarkPreview ? "#111827" : "#ffffff",
                    borderColor: isDarkPreview ? "#334155" : "#e2e8f0",
                    color: isDarkPreview ? "#cbd5e1" : "#334155",
                  }}
                >
                  Kartu Sekunder
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {onApply && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200">
          <p className="text-xs text-slate-500">
            {hasUnappliedChanges
              ? "Klik tombol di samping untuk menerapkan & menyimpan tema secara permanen."
              : "Tema pilihan ini sudah aktif sebagai tema default seluruh aplikasi."}
          </p>
          <button
            type="button"
            disabled={isApplying}
            onClick={() => void onApply(currentSerialized)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold shadow-xs transition-all disabled:opacity-60 shrink-0"
            style={{
              backgroundColor: previewPalette[600],
              color: previewPalette.fg,
            }}
          >
            {isApplying ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{isApplying ? "Menerapkan..." : "Aktifkan & Simpan Tema"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
