/** Formatting helpers: NPR currency, dates, delivery dates. */

export const cx = (...parts: (string | false | null | undefined)[]): string =>
  parts.filter(Boolean).join(' ');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/** 1250 -> "1,250"; 125000 -> "1,25,000" (Nepali/Indian grouping); 1250.5 -> "1,250.50". */
export function formatAmount(value: number): string {
  const rounded = round2(Math.abs(Number.isFinite(value) ? value : 0));
  const fixed = rounded.toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  let grouped = intPart;
  if (intPart.length > 3) {
    const last3 = intPart.slice(-3);
    const rest = intPart.slice(0, -3);
    grouped = `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}`;
  }
  const dec = decPart === '00' ? '' : `.${decPart}`;
  return `${grouped}${dec}`;
}

/** "NPR 1,250" (negative values render as "-NPR 1,250"). */
export function formatNpr(value: number): string {
  const n = Number.isFinite(value) ? value : 0;
  return `${n < 0 ? '-' : ''}NPR ${formatAmount(Math.abs(n))}`;
}

/** Signed amount for a khata statement line: "+ NPR 1,250" / "− NPR 500". */
export function formatSignedNpr(value: number): string {
  const n = Math.abs(value);
  return `${value < 0 ? '−' : '+'} NPR ${formatAmount(n)}`;
}

/** "1,25,000" or "1,250.5" */
export function formatNumber(value: number | null | undefined): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Number(value ?? 0));
}

const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));

export function toDate(value: string | number | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

/** "17 Dec 2026" in local time. */
export function formatDate(value?: string | number | Date | null): string {
  if (value == null) return '—';
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "17 Dec 2026, 2:05 PM" in local time. */
export function formatDateTime(value?: string | number | Date | null): string {
  if (value == null) return '—';
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return '—';
  let hours = d.getHours();
  const suffix = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${formatDate(d)}, ${hours}:${pad2(d.getMinutes())} ${suffix}`;
}

/** Formats a date-only string ("2026-12-18") without timezone shifting. */
export function formatDateOnly(ymd?: string | null): string {
  if (!ymd) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!m) return formatDate(ymd);
  const monthIndex = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (monthIndex < 0 || monthIndex > 11) return ymd;
  return `${day} ${MONTHS[monthIndex]} ${m[1]}`;
}

/** Local YYYY-MM-DD for a Date. */
export function toYmd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

export function sameYmd(a: Date, b: Date): boolean {
  return toYmd(a) === toYmd(b);
}

/**
 * The API stores a timestamp and re-serializes the UTC date part, so we send
 * local noon to avoid the chosen day drifting across timezones.
 */
export function localNoonIso(d: Date): string {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0).toISOString();
}

/** "Today" / "Tomorrow" / "17 Dec 2026" relative to today. */
export function relativeDayLabel(d: Date): string {
  const today = startOfDay(new Date());
  const target = startOfDay(d);
  const diff = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return formatDate(d);
}

export function roundMoney(value: number): number {
  return round2(value);
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : plural ?? `${singular}s`;
}
