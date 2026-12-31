export type ThemeMode = "light" | "dark";

export interface ThemeConfig {
  mode: ThemeMode;
  accent: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  accent: string;
}

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  mode: "light",
  accent: "#059669",
};

export const THEME_PRESETS: ThemePreset[] = [
  { id: "emerald", name: "Emerald Hijau", accent: "#059669" },
  { id: "blue", name: "Biru Safir", accent: "#2563eb" },
  { id: "teal", name: "Teal Zamrud", accent: "#0d9488" },
  { id: "indigo", name: "Indigo Modern", accent: "#4f46e5" },
  { id: "grove", name: "Hijau Grove", accent: "#4a6741" },
  { id: "amber", name: "Emas / Amber", accent: "#d97706" },
  { id: "purple", name: "Ungu Royal", accent: "#7c3aed" },
  { id: "rose", name: "Merah Marun", accent: "#be123c" },
];

export const THEME_STYLE_ELEMENT_ID = "rq-global-theme";
export const THEME_UPDATED_EVENT = "rq-theme-updated";

export function normalizeHexColor(
  input?: string | null,
  fallback: string = DEFAULT_THEME_CONFIG.accent
): string {
  if (!input) return fallback;
  const trimmed = input.trim();
  const hexNoHash = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;

  if (/^[0-9a-fA-F]{3}$/.test(hexNoHash)) {
    const expanded = hexNoHash
      .split("")
      .map((ch) => ch + ch)
      .join("")
      .toLowerCase();
    return `#${expanded}`;
  }

  if (/^[0-9a-fA-F]{6}$/.test(hexNoHash)) {
    return `#${hexNoHash.toLowerCase()}`;
  }

  return fallback;
}

export function parseThemeConfig(raw?: string | null): ThemeConfig {
  if (!raw || !raw.trim()) {
    return { ...DEFAULT_THEME_CONFIG };
  }

  const trimmed = raw.trim();

  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as { mode?: unknown; accent?: unknown };
      const mode: ThemeMode = parsed.mode === "dark" ? "dark" : "light";
      const accent = normalizeHexColor(
        typeof parsed.accent === "string" ? parsed.accent : undefined
      );
      return { mode, accent };
    } catch {
      return { ...DEFAULT_THEME_CONFIG };
    }
  }

  const preset = THEME_PRESETS.find((p) => p.id === trimmed.toLowerCase());
  if (preset) {
    return { mode: "light", accent: preset.accent };
  }

  return {
    mode: "light",
    accent: normalizeHexColor(trimmed),
  };
}

export function serializeThemeConfig(config: ThemeConfig): string {
  return JSON.stringify({
    mode: config.mode === "dark" ? "dark" : "light",
    accent: normalizeHexColor(config.accent),
  });
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): RgbColor {
  const clean = normalizeHexColor(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function mixRgb(base: RgbColor, target: RgbColor, targetWeight: number): string {
  const w = Math.max(0, Math.min(1, targetWeight));
  return rgbToHex({
    r: base.r * (1 - w) + target.r * w,
    g: base.g * (1 - w) + target.g * w,
    b: base.b * (1 - w) + target.b * w,
  });
}

function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const linearize = (channel: number) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

export function getContrastForeground(hex: string): "#ffffff" | "#0f172a" {
  return getRelativeLuminance(hex) > 0.44 ? "#0f172a" : "#ffffff";
}

export interface ThemePalette {
  50: string;
  100: string;
  200: string;
  300: string;
  400: string;
  500: string;
  600: string;
  700: string;
  800: string;
  900: string;
  950: string;
  fg: "#ffffff" | "#0f172a";
}

export function generateThemePalette(accentHex: string): ThemePalette {
  const normalized = normalizeHexColor(accentHex);
  const base = hexToRgb(normalized);
  const white: RgbColor = { r: 255, g: 255, b: 255 };
  const deepDark: RgbColor = { r: 9, g: 14, b: 26 };

  return {
    50: mixRgb(base, white, 0.92),
    100: mixRgb(base, white, 0.84),
    200: mixRgb(base, white, 0.68),
    300: mixRgb(base, white, 0.48),
    400: mixRgb(base, white, 0.24),
    500: mixRgb(base, white, 0.1),
    600: normalized,
    700: mixRgb(base, deepDark, 0.16),
    800: mixRgb(base, deepDark, 0.32),
    900: mixRgb(base, deepDark, 0.5),
    950: mixRgb(base, deepDark, 0.7),
    fg: getContrastForeground(normalized),
  };
}

export function buildThemeCssText(config: ThemeConfig): string {
  const palette = generateThemePalette(config.accent);

  const sharedAccentVars = `
  --theme-50: ${palette[50]};
  --theme-100: ${palette[100]};
  --theme-200: ${palette[200]};
  --theme-300: ${palette[300]};
  --theme-400: ${palette[400]};
  --theme-500: ${palette[500]};
  --theme-600: ${palette[600]};
  --theme-700: ${palette[700]};
  --theme-800: ${palette[800]};
  --theme-900: ${palette[900]};
  --theme-950: ${palette[950]};
  --theme-accent: ${palette[600]};
  --theme-accent-hover: ${palette[700]};
  --theme-fg: ${palette.fg};
  --primary: ${palette[600]};
  --primary-foreground: ${palette.fg};
  --ring: ${palette[500]};
  --sidebar-primary: ${palette[600]};
  --sidebar-primary-foreground: ${palette.fg};
  --color-emerald-50: ${palette[50]};
  --color-emerald-100: ${palette[100]};
  --color-emerald-200: ${palette[200]};
  --color-emerald-300: ${palette[300]};
  --color-emerald-400: ${palette[400]};
  --color-emerald-500: ${palette[500]};
  --color-emerald-600: ${palette[600]};
  --color-emerald-700: ${palette[700]};
  --color-emerald-800: ${palette[800]};
  --color-emerald-900: ${palette[900]};
  --color-emerald-950: ${palette[950]};
  --color-teal-50: ${palette[50]};
  --color-teal-100: ${palette[100]};
  --color-teal-200: ${palette[200]};
  --color-teal-300: ${palette[300]};
  --color-teal-400: ${palette[400]};
  --color-teal-500: ${palette[500]};
  --color-teal-600: ${palette[600]};
  --color-teal-700: ${palette[700]};
  --color-teal-800: ${palette[800]};
  --color-teal-900: ${palette[900]};
  --color-teal-950: ${palette[950]};
  --color-indigo-50: ${palette[50]};
  --color-indigo-100: ${palette[100]};
  --color-indigo-200: ${palette[200]};
  --color-indigo-300: ${palette[300]};
  --color-indigo-400: ${palette[400]};
  --color-indigo-500: ${palette[500]};
  --color-indigo-600: ${palette[600]};
  --color-indigo-700: ${palette[700]};
  --color-indigo-800: ${palette[800]};
  --color-indigo-900: ${palette[900]};
  --color-indigo-950: ${palette[950]};`;

  const lightModeVars = `
  --background: #ffffff;
  --foreground: #0f172a;
  --card: #ffffff;
  --card-foreground: #0f172a;
  --popover: #ffffff;
  --popover-foreground: #0f172a;
  --secondary: #f8fafc;
  --secondary-foreground: #0f172a;
  --muted: #f8fafc;
  --muted-foreground: #64748b;
  --accent: ${palette[50]};
  --accent-foreground: ${palette[700]};
  --border: #e2e8f0;
  --input: #e2e8f0;
  --sidebar: #ffffff;
  --sidebar-foreground: #0f172a;
  --sidebar-accent: ${palette[50]};
  --sidebar-accent-foreground: ${palette[700]};
  --sidebar-border: #e2e8f0;
  --sidebar-ring: ${palette[500]};
  --bg-canvas: #ffffff;
  --bg-surface: #ffffff;
  --bg-muted: #f8fafc;
  --text-ink: #0f172a;
  --text-mute: #475569;
  --text-ash: #94a3b8;
  --border-line: #e2e8f0;
  --border-strong: #cbd5e1;
  --primary-accent: ${palette[600]};
  --primary-accent-hover: ${palette[700]};
  --radius-card: 20px;
  --radius-btn: 9999px;
  --shadow-soft: 0 10px 30px rgba(15, 23, 42, 0.06);
  --color-slate-50: #fafbfc;`;

  const darkModeVars = `
  color-scheme: dark;
  --background: #090e1a;
  --foreground: #f1f5f9;
  --card: #111827;
  --card-foreground: #f1f5f9;
  --popover: #111827;
  --popover-foreground: #f1f5f9;
  --secondary: #1e293b;
  --secondary-foreground: #f1f5f9;
  --muted: #1e293b;
  --muted-foreground: #94a3b8;
  --accent: color-mix(in srgb, ${palette[500]} 18%, #111827);
  --accent-foreground: ${palette[300]};
  --border: #1f2937;
  --input: #334155;
  --sidebar: #0b1120;
  --sidebar-foreground: #e2e8f0;
  --sidebar-accent: color-mix(in srgb, ${palette[500]} 18%, #0b1120);
  --sidebar-accent-foreground: ${palette[300]};
  --sidebar-border: #1e293b;
  --sidebar-ring: ${palette[500]};
  --bg-canvas: #090e1a;
  --bg-surface: #111827;
  --bg-muted: #1e293b;
  --text-ink: #f1f5f9;
  --text-mute: #cbd5e1;
  --text-ash: #94a3b8;
  --border-line: #1f2937;
  --border-strong: #334155;
  --primary-accent: ${palette[500]};
  --primary-accent-hover: ${palette[400]};
  --radius-card: 20px;
  --radius-btn: 9999px;
  --shadow-soft: 0 10px 30px rgba(0, 0, 0, 0.35);`;

  return `
html[data-app-themed="true"]:not(:has([data-theme-exempt])) {
${sharedAccentVars}
${config.mode === "dark" ? darkModeVars : lightModeVars}
}`.trim();
}

export function applyThemeToDocument(config: ThemeConfig): void {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  html.setAttribute("data-app-themed", "true");
  html.setAttribute("data-theme-mode", config.mode);

  let styleEl = document.getElementById(THEME_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = THEME_STYLE_ELEMENT_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = buildThemeCssText(config);

  window.dispatchEvent(new CustomEvent<ThemeConfig>(THEME_UPDATED_EVENT, { detail: config }));
}
