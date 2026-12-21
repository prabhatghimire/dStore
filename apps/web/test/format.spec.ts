import {
  addDays,
  cx,
  formatAmount,
  formatDate,
  formatDateOnly,
  formatNpr,
  formatSignedNpr,
  pluralize,
  relativeDayLabel,
  roundMoney,
  sameYmd,
  startOfDay,
  toYmd,
} from '../src/lib/format';

describe('formatAmount', () => {
  it('uses Nepali/Indian digit grouping', () => {
    expect(formatAmount(0)).toBe('0');
    expect(formatAmount(999)).toBe('999');
    expect(formatAmount(1250)).toBe('1,250');
    expect(formatAmount(125000)).toBe('1,25,000');
    expect(formatAmount(12345678)).toBe('1,23,45,678');
  });

  it('keeps two decimals only when they carry value', () => {
    expect(formatAmount(1250.5)).toBe('1,250.50');
    expect(formatAmount(1250.456)).toBe('1,250.46');
    expect(formatAmount(1250.004)).toBe('1,250');
  });

  it('treats negatives and non-finite input as absolute/zero', () => {
    expect(formatAmount(-1250)).toBe('1,250');
    expect(formatAmount(Number.NaN)).toBe('0');
    expect(formatAmount(Number.POSITIVE_INFINITY)).toBe('0');
  });
});

describe('NPR helpers', () => {
  it('formats amounts with the NPR prefix', () => {
    expect(formatNpr(1250)).toBe('NPR 1,250');
    expect(formatNpr(0)).toBe('NPR 0');
    expect(formatNpr(125000)).toBe('NPR 1,25,000');
  });

  it('keeps the minus sign in front of the prefix', () => {
    expect(formatNpr(-500)).toBe('-NPR 500');
    expect(formatNpr(Number.NaN)).toBe('NPR 0');
  });

  it('formats signed khata deltas with a real minus sign', () => {
    expect(formatSignedNpr(500)).toBe('+ NPR 500');
    expect(formatSignedNpr(-500)).toBe('− NPR 500');
    expect(formatSignedNpr(0)).toBe('+ NPR 0');
  });
});

describe('roundMoney', () => {
  it('rounds to paisa', () => {
    expect(roundMoney(10.005)).toBeCloseTo(10.01, 2);
    expect(roundMoney(1000)).toBe(1000);
    expect(roundMoney(99.999)).toBe(100);
  });
});

describe('pluralize', () => {
  it('handles the singular and the default plural', () => {
    expect(pluralize(1, 'product')).toBe('product');
    expect(pluralize(0, 'product')).toBe('products');
    expect(pluralize(2, 'unit')).toBe('units');
  });

  it('accepts an explicit irregular plural', () => {
    expect(pluralize(1, 'entry', 'entries')).toBe('entry');
    expect(pluralize(3, 'entry', 'entries')).toBe('entries');
  });
});

describe('cx', () => {
  it('joins truthy class names', () => {
    expect(cx('a', false, null, undefined, 'b')).toBe('a b');
    expect(cx()).toBe('');
  });
});

describe('dates', () => {
  it('formats dates in local time', () => {
    expect(formatDate(new Date(2026, 11, 17))).toBe('17 Dec 2026');
    expect(formatDate('2026-01-05T10:00:00')).toBe('5 Jan 2026');
    expect(formatDate(null)).toBe('—');
    expect(formatDate(undefined)).toBe('—');
    expect(formatDate('not a date')).toBe('—');
  });

  it('formats date-only API strings without timezone shifting', () => {
    expect(formatDateOnly('2026-12-18')).toBe('18 Dec 2026');
    expect(formatDateOnly('2026-12-18T00:00:00.000Z')).toBe('18 Dec 2026');
    expect(formatDateOnly(null)).toBe('—');
    expect(formatDateOnly('')).toBe('—');
  });

  it('converts to local YYYY-MM-DD and compares days', () => {
    expect(toYmd(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(sameYmd(new Date(2026, 0, 5, 9), new Date(2026, 0, 5, 22))).toBe(true);
    expect(sameYmd(new Date(2026, 0, 5), new Date(2026, 0, 6))).toBe(false);
  });

  it('adds days without mutating the input', () => {
    const base = startOfDay(new Date(2026, 11, 31));
    expect(toYmd(addDays(base, 1))).toBe('2027-01-01');
    expect(toYmd(base)).toBe('2026-12-31');
  });

  it('labels relative days', () => {
    const today = startOfDay(new Date());
    expect(relativeDayLabel(today)).toBe('Today');
    expect(relativeDayLabel(addDays(today, 1))).toBe('Tomorrow');
    expect(relativeDayLabel(addDays(today, -1))).toBe('Yesterday');
    expect(relativeDayLabel(addDays(today, 3))).toBe(formatDate(addDays(today, 3)));
  });
});
