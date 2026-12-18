import {
  isProd,
  normalizePhone,
  npr,
  startOfDay,
  startOfMonth,
} from '../../src/common/util';

describe('common/util', () => {
  describe('normalizePhone', () => {
    it.each([
      ['9812345678', '9812345678'],
      ['+977 9812345678', '9812345678'],
      ['977-981-234-5678', '9812345678'],
      ['09812345678', '9812345678'],
      [' 98 12 34 56 78 ', '9812345678'],
      [9812345678 as unknown, '9812345678'],
      [null, ''],
      [undefined, ''],
      ['', ''],
      ['abc', ''],
      ['977', '977'],
    ])('normalises %p to %p', (raw, expected) => {
      expect(normalizePhone(raw)).toBe(expected);
    });
  });

  describe('npr', () => {
    it('formats whole rupees with Indian/Nepali grouping and no decimals', () => {
      expect(npr(12500)).toBe('NPR 12,500');
      expect(npr(125000)).toBe('NPR 1,25,000');
      expect(npr(1000)).toBe('NPR 1,000');
      expect(npr(0)).toBe('NPR 0');
    });

    it('keeps two decimals only when paisa are present', () => {
      expect(npr(1250.5)).toBe('NPR 1,250.50');
      expect(npr(100.25)).toBe('NPR 100.25');
      expect(npr(99.999)).toBe('NPR 100');
    });
  });

  describe('date boundaries', () => {
    it('startOfDay zeroes the time in local time', () => {
      const d = startOfDay(new Date(2026, 11, 18, 17, 45, 12, 345));
      expect(d.getFullYear()).toBe(2026);
      expect(d.getMonth()).toBe(11);
      expect(d.getDate()).toBe(18);
      expect(d.getHours()).toBe(0);
      expect(d.getMinutes()).toBe(0);
      expect(d.getSeconds()).toBe(0);
      expect(d.getMilliseconds()).toBe(0);
    });

    it('startOfMonth returns the first day at midnight', () => {
      const d = startOfMonth(new Date(2026, 11, 18, 17, 45));
      expect(d.getFullYear()).toBe(2026);
      expect(d.getMonth()).toBe(11);
      expect(d.getDate()).toBe(1);
      expect(d.getHours()).toBe(0);
      expect(d.getMinutes()).toBe(0);
    });

    it('does not mutate the input date', () => {
      const original = new Date(2026, 11, 18, 17, 45);
      startOfDay(original);
      startOfMonth(original);
      expect(original.getHours()).toBe(17);
      expect(original.getDate()).toBe(18);
    });
  });

  describe('isProd', () => {
    const original = process.env.NODE_ENV;

    afterEach(() => {
      process.env.NODE_ENV = original;
    });

    it('is true only when NODE_ENV is production', () => {
      process.env.NODE_ENV = 'production';
      expect(isProd()).toBe(true);
      process.env.NODE_ENV = 'development';
      expect(isProd()).toBe(false);
      process.env.NODE_ENV = 'test';
      expect(isProd()).toBe(false);
    });
  });
});
