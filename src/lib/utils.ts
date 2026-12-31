import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { formatDateID, formatTimeID } from "./date"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatRp(amount: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getMonthName(month: number) {
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  return months[month - 1] || '';
}

export function formatWhatsAppStyle(text: string) {
  if (!text) return "";
  
  // Escape HTML first
  const escapeHtml = (unsafe: string) => {
    return unsafe
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;")
         .replace(/'/g, "&#039;");
  };
  
  let html = escapeHtml(text);

  // *bold* -> <strong>bold</strong> (abaikan tanda di tengah kata/angka/URL)
  html = html.replace(/(^|[\s(>])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?=$|[\s.,!?;:)<])/g, "$1<strong>$2</strong>");

  // -italic- -> <em>italic</em> (abaikan nomor telepon 0813-9494-0401, rentang Senin-Rabu, atau list)
  html = html.replace(/(^|[\s(>])-([^\s-](?:[^-\n]*?[^\s-])?)-(?=$|[\s.,!?;:)<])/g, "$1<em>$2</em>");

  // _underline_ -> <u>underline</u> (abaikan underscore di tengah URL/nama file)
  html = html.replace(/(^|[\s(>])_([^\s_](?:[^_\n]*?[^\s_])?)_(?=$|[\s.,!?;:)<])/g, "$1<u>$2</u>");

  return html;
}

export function formatTanggal(dateStr: string | Date | number | null | undefined): string {
  return formatDateID(dateStr);
}

export function formatWaktu(dateStr: string | Date | number | null | undefined): string {
  if (!dateStr) return "-";
  const formatted = formatTimeID(dateStr);
  return formatted === "-" ? "-" : `${formatted} WIB`;
}

export function formatNominal(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return "0";
  return new Intl.NumberFormat('id-ID', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.trunc(amount));
}

export function parseNominal(input: string | number | null | undefined): number {
  if (typeof input === 'number') {
    return Number.isFinite(input) ? Math.max(0, Math.floor(input)) : 0;
  }
  if (!input) return 0;
  const digits = input.replace(/\D/g, '');
  if (!digits) return 0;
  const parsed = parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatRibuanInput(input: string | number | null | undefined): string {
  const num = parseNominal(input);
  return num > 0 ? formatNominal(num) : '';
}
