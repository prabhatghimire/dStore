import {
  addDays,
  formatAmount,
  formatDate,
  formatDateOnly,
  formatDateTime,
  formatNpr,
  formatSignedNpr,
  localNoonIso,
  pluralize,
  relativeDayLabel,
  roundMoney,
  sameYmd,
  startOfDay,
  toYmd,
} from '../src/lib/format';

describe('mobile format helpers', () => {
  it('formatAmount groups digits the Nepali way and trims empty decimals', () => {
    expect(formatAmount(0)).toBe('0');
    expect(formatAmount(1250)).toBe('1,250');
    expect(formatAmount(125000)).toBe('1,25,000');
    expect(formatAmount(12345678)).toBe('1,23,45,678');
    expect(formatAmount(1250.5)).toBe('1,250.50');
    expect(formatAmount(999.999)).toBe('1,000');
    expect(formatAmount(-1250)).toBe('1,250');
    expect(formatAmount(Number.NaN)).toBe('0');
  });

  it('formatNpr renders NPR amounts with sign in front of the prefix', () => {
    expect(formatNpr(1250)).toBe('NPR 1,250');
    expect(formatNpr(0)).toBe('NPR 0');
    expect(formatNpr(-1250)).toBe('-NPR 1,250');
    expect(formatNpr(Number.NaN)).toBe('NPR 0');
  });

  it('formatSignedNpr prefixes direction markers for khata lines', () => {
    expect(formatSignedNpr(1300)).toBe('+ NPR 1,300');
    expect(formatSignedNpr(-500)).toBe('− NPR 500');
    expect(formatSignedNpr(0)).toBe('+ NPR 0');
  });

  it('formats local dates and times', () => {
    const d = new Date(2026, 11, 17, 14, 5);
    expect(formatDate(d)).toBe('17 Dec 2026');
    expect(formatDateTime(d)).toBe('17 Dec 2026, 2:05 PM');
    const midnight = new Date(2026, 0, 3, 0, 7);
    expect(formatDateTime(midnight)).toBe('3 Jan 2026, 12:07 AM');
    const noon = new Date(2026, 5, 9, 12, 0);
    expect(formatDateTime(noon)).toBe('9 Jun 2026, 12:00 PM');
    expect(formatDate('not-a-date')).toBe('—');
    expect(formatDateTime('not-a-date')).toBe('—');
    expect(formatDate(null)).toBe('—');
    expect(formatDateTime(undefined)).toBe('—');
  });

  it('formatDateOnly keeps date-only strings on the same calendar day', () => {
    expect(formatDateOnly('2026-12-18')).toBe('18 Dec 2026');
    expect(formatDateOnly('2026-01-01')).toBe('1 Jan 2026');
    expect(formatDateOnly(null)).toBe('—');
    expect(formatDateOnly('17 Dec 2026')).toBe('17 Dec 2026');
  });

  it('toYmd and round-trip helpers use local calendar days', () => {
    const d = new Date(2026, 0, 5, 23, 30);
    expect(toYmd(d)).toBe('2026-01-05');
    expect(toYmd(addDays(d, 3))).toBe('2026-01-08');
    expect(toYmd(addDays(new Date(2026, 11, 31, 8), 1))).toBe('2027-01-01');
    expect(sameYmd(new Date(2026, 4, 4, 1), new Date(2026, 4, 4, 23))).toBe(true);
    expect(sameYmd(new Date(2026, 4, 4), new Date(2026, 4, 5))).toBe(false);
    expect(toYmd(startOfDay(new Date(2026, 4, 4, 17, 45)))).toBe('2026-05-04');
  });

  it('localNoonIso sends local noon so the API date never drifts', () => {
    const iso = localNoonIso(new Date(2026, 11, 18, 23, 50));
    const parsed = new Date(iso);
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(11);
    expect(parsed.getDate()).toBe(18);
    expect(parsed.getHours()).toBe(12);
    expect(parsed.getMinutes()).toBe(0);
  });

  it('relativeDayLabel names today, tomorrow and yesterday and dates older days', () => {
    const today = new Date();
    expect(relativeDayLabel(today)).toBe('Today');
    expect(relativeDayLabel(addDays(today, 1))).toBe('Tomorrow');
    expect(relativeDayLabel(addDays(today, -1))).toBe('Yesterday');
    expect(relativeDayLabel(addDays(today, 5))).toBe(formatDate(addDays(today, 5)));
  });

  it('roundMoney rounds to two decimals', () => {
    expect(roundMoney(10.005)).toBe(10.01);
    expect(roundMoney(1234.567)).toBe(1234.57);
    expect(roundMoney(1300)).toBe(1300);
  });

  it('pluralize picks singular only for one', () => {
    expect(pluralize(1, 'item')).toBe('item');
    expect(pluralize(0, 'item')).toBe('items');
    expect(pluralize(2, 'bag')).toBe('bags');
    expect(pluralize(2, 'box', 'boxes')).toBe('boxes');
  });
});
