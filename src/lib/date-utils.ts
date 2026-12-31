import { formatDateID, formatTimeID } from "./date";

/**
 * Helper formatter tanggal dan waktu sesuai aturan GEMINI.md:
 * 1. Zona waktu wajib Asia/Jakarta (WIB GMT+7).
 * 2. Format tanggal wajib menggunakan pemisah garis miring (/) -> DD/MM/YYYY (contoh: 28/03/2026).
 * 3. Format jam wajib 24 Jam -> HH:mm (contoh: 14:30).
 */
export function formatDateWIB(date: Date | string | number | null | undefined): string {
  return formatDateID(date);
}

export function formatTimeWIB(date: Date | string | number | null | undefined): string {
  return formatTimeID(date);
}

export function formatDateTimeWIB(date: Date | string | number | null | undefined): string {
  if (!date) return "-";
  const dStr = formatDateWIB(date);
  const tStr = formatTimeWIB(date);
  if (dStr === "-" || tStr === "-") return "-";
  return `${dStr} ${tStr} WIB`;
}
