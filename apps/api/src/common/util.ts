import { Transform } from 'class-transformer';

/** Normalise a Nepali mobile number to 10 digits (strips +977, 977, spaces, dashes). */
export const normalizePhone = (raw: unknown): string => {
  let value = String(raw ?? '').replace(/[^\d]/g, '');
  if (value.length === 13 && value.startsWith('977')) value = value.slice(3);
  if (value.length === 11 && value.startsWith('0')) value = value.slice(1);
  return value;
};

export const NormalizePhone = () => Transform(({ value }) => normalizePhone(value));

export const isProd = (): boolean => process.env.NODE_ENV === 'production';

/** Format a rupee amount with Nepali/Indian grouping: 12500 -> "NPR 12,500". */
export const npr = (value: number): string => {
  const hasDecimals = Math.round(value * 100) % 100 !== 0;
  return `NPR ${value.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
};

export const startOfDay = (d: Date): Date => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export const startOfMonth = (d: Date): Date => {
  const x = new Date(d.getFullYear(), d.getMonth(), 1);
  x.setHours(0, 0, 0, 0);
  return x;
};
