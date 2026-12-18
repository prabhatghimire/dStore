import {
  cx,
  formatDate,
  formatDateTime,
  formatDay,
  formatMoney,
  formatNPR,
  formatNumber,
  MOVEMENT_LABEL,
  NEXT_ACTIONS,
  ORDER_STATUS_LABEL,
  ORDER_TABS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABEL,
  RETAILER_STATUS_LABEL,
} from '../src/lib/format';
import type { OrderStatus } from '../src/lib/types';

const STATUSES: OrderStatus[] = ['PLACED', 'APPROVED', 'ON_HOLD', 'DISPATCHED', 'DELIVERED', 'CANCELLED'];

describe('admin format helpers', () => {
  it('cx joins truthy class names', () => {
    expect(cx('a', false, undefined, null, '', 'b')).toBe('a b');
    expect(cx()).toBe('');
  });

  it('formatMoney uses Indian digit grouping and up to two decimals', () => {
    expect(formatMoney(0)).toBe('0');
    expect(formatMoney(null)).toBe('0');
    expect(formatMoney(undefined)).toBe('0');
    expect(formatMoney(1250)).toBe('1,250');
    expect(formatMoney(125000)).toBe('1,25,000');
    expect(formatMoney(12345678.5)).toBe('1,23,45,678.5');
    expect(formatMoney(-2500)).toBe('-2,500');
  });

  it('formatNPR prefixes NPR', () => {
    expect(formatNPR(1250)).toBe('NPR 1,250');
    expect(formatNPR(0)).toBe('NPR 0');
    expect(formatNPR(undefined)).toBe('NPR 0');
    expect(formatNPR(-500)).toBe('NPR -500');
  });

  it('formatNumber groups whole numbers', () => {
    expect(formatNumber(125000)).toBe('1,25,000');
    expect(formatNumber(null)).toBe('0');
  });

  it('formats local date-times and dates', () => {
    const local = new Date(2026, 11, 17, 21, 10).toISOString();
    expect(formatDateTime(local)).toBe('17 Dec 2026, 21:10');
    expect(formatDate(local)).toBe('17 Dec 2026');
    const morning = new Date(2026, 0, 5, 9, 5).toISOString();
    expect(formatDateTime(morning)).toBe('05 Jan 2026, 09:05');
    expect(formatDateTime(null)).toBe('—');
    expect(formatDate(undefined)).toBe('—');
  });

  it('formatDay keeps date-only strings on the same calendar day', () => {
    expect(formatDay('2026-12-17')).toBe('17 Dec 2026');
    expect(formatDay('2026-01-01')).toBe('01 Jan 2026');
    expect(formatDay('2026-12-17T23:59:00.000Z')).toBe('17 Dec 2026');
    expect(formatDay(null)).toBe('—');
    expect(formatDay('')).toBe('—');
  });

  it('publishes labels for every order, retailer and payment status', () => {
    expect(Object.keys(ORDER_STATUS_LABEL).sort()).toEqual([...STATUSES].sort());
    expect(ORDER_STATUS_LABEL).toMatchObject({
      PLACED: 'Placed',
      APPROVED: 'Approved',
      ON_HOLD: 'On hold',
      DISPATCHED: 'Dispatched',
      DELIVERED: 'Delivered',
      CANCELLED: 'Cancelled',
    });
    expect(Object.keys(RETAILER_STATUS_LABEL).sort()).toEqual(['APPROVED', 'PENDING', 'SUSPENDED']);
    expect(PAYMENT_METHODS).toEqual(['CASH', 'ESEWA', 'KHALTI', 'BANK', 'CHEQUE']);
    for (const method of PAYMENT_METHODS) expect(PAYMENT_METHOD_LABEL[method]).toBeTruthy();
    expect(MOVEMENT_LABEL).toMatchObject({ PURCHASE_IN: 'Purchase in', ORDER_OUT: 'Order out' });
  });

  it('lists an All tab plus every status in workflow order', () => {
    expect(ORDER_TABS.map((t) => t.key)).toEqual(['ALL', 'PLACED', 'APPROVED', 'ON_HOLD', 'DISPATCHED', 'DELIVERED', 'CANCELLED']);
    for (const tab of ORDER_TABS) expect(tab.label).toBeTruthy();
  });

  it('mirrors the server transition table in NEXT_ACTIONS', () => {
    const allowed: Record<OrderStatus, OrderStatus[]> = {
      PLACED: ['APPROVED', 'ON_HOLD', 'CANCELLED'],
      ON_HOLD: ['APPROVED', 'CANCELLED'],
      APPROVED: ['DISPATCHED', 'CANCELLED'],
      DISPATCHED: ['DELIVERED'],
      DELIVERED: [],
      CANCELLED: [],
    };
    for (const status of STATUSES) {
      const actions = NEXT_ACTIONS[status];
      expect(actions.map((a) => a.status)).toEqual(allowed[status]);
      for (const action of actions) {
        expect(action.label).toBeTruthy();
        expect(action.effect.length).toBeGreaterThan(20);
        expect(action.needsReason === true).toBe(action.status === 'CANCELLED');
      }
    }
  });
});
