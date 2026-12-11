import dayjs from 'dayjs';
import 'dayjs/locale/id';

dayjs.locale('id');

/**
 * Prevents the +7h shift bug on MySQL local WIB datetimes serialized with trailing 'Z'.
 */
export function parseDbDate(value?: string | Date | null): dayjs.Dayjs | null {
  if (!value) return null;
  if (value instanceof Date) return dayjs(value);
  const cleaned = value.trim().replace(/Z$/i, '');
  const parsed = dayjs(cleaned);
  return parsed.isValid() ? parsed : null;
}

/** Card & list date format: "Sab, 8 Nov" or "Sab, 8 Nov 2025" when year differs */
export function formatCardDate(value?: string | Date | null): string {
  const d = parseDbDate(value);
  if (!d) return '-';
  const sameYear = d.year() === dayjs().year();
  return d.format(sameYear ? 'ddd, D MMM' : 'ddd, D MMM YYYY');
}

/** Detail & ticket date format: "Sabtu, 8 November 2026" */
export function formatFullDate(value?: string | Date | null): string {
  const d = parseDbDate(value);
  if (!d) return '-';
  return d.format('dddd, D MMMM YYYY');
}

/** 24h practice hours: "08:00–12:00" */
export function formatTimeRange(start?: string | null, end?: string | null): string {
  const trimSec = (t?: string | null) => (t ? t.trim().slice(0, 5) : '');
  const s = trimSec(start);
  const e = trimSec(end);
  if (s && e) return `${s}–${e}`;
  return s || e || '-';
}

/** Non-breaking space Rupiah formatter ("Rp\u00A0150.000") */
export function formatRupiah(amount?: number | null): string {
  const num = Number(amount ?? 0);
  const formatted = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(
    Number.isFinite(num) ? num : 0,
  );
  return `Rp\u00A0${formatted}`;
}

/** Safely parses YYYY-MM-DD or Indonesian date string ("12 Des 2026") to YYYY-MM-DD */
export function toIsoDateOnly(val?: string | null): string | null {
  if (!val) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(val.trim())) return val.trim();
  const d = parseDbDate(val);
  if (d && d.isValid()) return d.format('YYYY-MM-DD');

  const monthMap: Record<string, string> = {
    jan: '01', peb: '02', feb: '02', mar: '03', apr: '04', mei: '05', may: '05',
    jun: '06', jul: '07', agu: '08', agt: '08', aug: '08', sep: '09', okt: '10',
    oct: '10', nop: '11', nov: '11', des: '12', dec: '12',
  };
  const match = val.match(/(\d{1,2})\s+([A-Za-z]+)\s*(\d{4})?/);
  if (match) {
    const day = match[1].padStart(2, '0');
    const month = monthMap[match[2].toLowerCase().slice(0, 3)];
    const year = match[3] || String(new Date().getFullYear());
    if (month) return `${year}-${month}-${day}`;
  }
  return null;
}

/** Human-readable countdown label for appointment tickets */
export function getAppointmentCountdown(isoDate?: string | null): {
  label: string;
  tone: 'info' | 'warning' | 'success' | 'neutral';
  daysDiff: number | null;
} {
  const normalized = toIsoDateOnly(isoDate);
  if (!normalized) return { label: 'Terjadwal', tone: 'info', daysDiff: null };
  const target = dayjs(normalized).startOf('day');
  const today = dayjs().startOf('day');
  const diff = target.diff(today, 'day');
  if (diff < 0) return { label: 'Jadwal lewat', tone: 'neutral', daysDiff: diff };
  if (diff === 0) return { label: 'Hari ini', tone: 'success', daysDiff: 0 };
  if (diff === 1) return { label: 'Besok', tone: 'warning', daysDiff: 1 };
  return { label: `${diff}\u00A0hari lagi`, tone: 'info', daysDiff: diff };
}
