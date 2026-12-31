export interface WibDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: string;
  isoDateString: string;
  hhmm: string;
}

export function formatDateID(date: Date | string | number | null | undefined): string {
  if (!date) return '-';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '-';
  // Options to ensure DD/MM/YYYY format explicitly in WIB
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  return formatter.format(d);
}

export function formatTimeID(date: Date | string | number | null | undefined): string {
  if (!date) return '-';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '-';
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });
  return formatter.format(d);
}

export function formatDateTimeID(date: Date | string | number | null | undefined): string {
  if (!date) return '-';
  return `${formatDateID(date)} ${formatTimeID(date)}`;
}

export function getWibDateParts(input: Date | string | number = new Date()): WibDateParts {
  const d = new Date(input);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const weekdayRaw = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
  }).format(d);
  const weekday = weekdayRaw.charAt(0).toUpperCase() + weekdayRaw.slice(1).toLowerCase();

  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    weekday,
    isoDateString: `${map.year}-${map.month}-${map.day}`,
    hhmm: `${map.hour}:${map.minute}`,
  };
}

export function addWibDays(isoDateString: string, deltaDays: number): string {
  const d = new Date(`${isoDateString.slice(0, 10)}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function getWibDayBounds(isoDateString: string): { start: Date; end: Date; dateStr: string } {
  const clean = isoDateString.slice(0, 10);
  return {
    start: new Date(`${clean}T00:00:00.000+07:00`),
    end: new Date(`${clean}T23:59:59.999+07:00`),
    dateStr: clean,
  };
}

export function getWibMonthBounds(bulan: number, tahun: number): { start: Date; end: Date; daysInMonth: number } {
  const mm = String(bulan).padStart(2, '0');
  const daysInMonth = new Date(Date.UTC(tahun, bulan, 0)).getUTCDate();
  const dd = String(daysInMonth).padStart(2, '0');
  return {
    start: new Date(`${tahun}-${mm}-01T00:00:00.000+07:00`),
    end: new Date(`${tahun}-${mm}-${dd}T23:59:59.999+07:00`),
    daysInMonth,
  };
}

export function getWibDayOfWeek(isoDateString: string): number {
  return new Date(`${isoDateString.slice(0, 10)}T12:00:00.000Z`).getUTCDay();
}
