import {
  buildOrderTimeline,
  ledgerEntryKind,
  ledgerEntryLabel,
  ORDER_FILTERS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONE,
  orderSummaryLine,
  PAYMENT_METHOD_LABELS,
  paymentHint,
  RETAILER_STATUS_LABELS,
} from '../src/lib/orders';
import type { OrderStatus } from '../src/types';
import { makeEntry, makeOrder } from './helpers';

const STATUSES: OrderStatus[] = ['PLACED', 'APPROVED', 'ON_HOLD', 'DISPATCHED', 'DELIVERED', 'CANCELLED'];

describe('mobile order helpers', () => {
  it('labels and tones cover every order status', () => {
    expect(Object.keys(ORDER_STATUS_LABELS).sort()).toEqual([...STATUSES].sort());
    expect(Object.keys(ORDER_STATUS_TONE).sort()).toEqual([...STATUSES].sort());
    expect(ORDER_STATUS_LABELS).toMatchObject({
      PLACED: 'Placed',
      APPROVED: 'Approved',
      ON_HOLD: 'On hold',
      DISPATCHED: 'Dispatched',
      DELIVERED: 'Delivered',
      CANCELLED: 'Cancelled',
    });
    for (const status of STATUSES) {
      expect(ORDER_STATUS_TONE[status].bg).toBeTruthy();
      expect(ORDER_STATUS_TONE[status].fg).toBeTruthy();
    }
    expect(PAYMENT_METHOD_LABELS).toEqual({ COD: 'Cash on Delivery', CREDIT: 'Credit (Khata)' });
    expect(RETAILER_STATUS_LABELS.APPROVED).toBe('Approved');
  });

  it('offers filter chips in workflow order', () => {
    expect(ORDER_FILTERS.map((f) => f.key)).toEqual(['ALL', 'PLACED', 'APPROVED', 'ON_HOLD', 'DISPATCHED', 'DELIVERED', 'CANCELLED']);
    expect(ORDER_FILTERS[0].label).toBe('All');
  });

  it('orderSummaryLine shows quantity and payment method', () => {
    expect(orderSummaryLine(makeOrder({ totalQty: 2, paymentMethod: 'COD' }))).toBe('2 items · Cash on Delivery');
    expect(orderSummaryLine(makeOrder({ totalQty: 1, paymentMethod: 'CREDIT' }))).toBe('1 item · Credit');
    expect(orderSummaryLine(makeOrder({ totalQty: undefined, itemCount: 3, paymentMethod: 'COD' }))).toBe(
      '3 items · Cash on Delivery',
    );
  });

  describe('buildOrderTimeline', () => {
    it('shows placed only as done and the rest pending for a new order', () => {
      const steps = buildOrderTimeline(makeOrder({ status: 'PLACED' }));
      expect(steps.map((s) => [s.key, s.state])).toEqual([
        ['PLACED', 'done'],
        ['APPROVED', 'pending'],
        ['DISPATCHED', 'pending'],
        ['DELIVERED', 'pending'],
      ]);
    });

    it('tracks approved, dispatched and delivered progress using events and timestamps', () => {
      const events = [
        { id: 'e1', fromStatus: null, toStatus: 'PLACED' as const, note: 'Order placed', actorRole: 'RETAILER', createdAt: '2026-12-17T10:00:00.000Z' },
        { id: 'e2', fromStatus: 'PLACED' as const, toStatus: 'APPROVED' as const, note: 'Order approved', actorRole: 'ADMIN', createdAt: '2026-12-17T11:00:00.000Z' },
      ];
      expect(buildOrderTimeline(makeOrder({ status: 'APPROVED', events })).map((s) => [s.key, s.state])).toEqual([
        ['PLACED', 'done'],
        ['APPROVED', 'current'],
        ['DISPATCHED', 'pending'],
        ['DELIVERED', 'pending'],
      ]);

      expect(
        buildOrderTimeline(makeOrder({ status: 'DISPATCHED', dispatchedAt: '2026-12-17T12:00:00.000Z', events })).map(
          (s) => [s.key, s.state],
        ),
      ).toEqual([
        ['PLACED', 'done'],
        ['APPROVED', 'done'],
        ['DISPATCHED', 'current'],
        ['DELIVERED', 'pending'],
      ]);

      expect(
        buildOrderTimeline(
          makeOrder({
            status: 'DELIVERED',
            dispatchedAt: '2026-12-17T12:00:00.000Z',
            deliveredAt: '2026-12-17T16:00:00.000Z',
            events,
          }),
        ).map((s) => [s.key, s.state]),
      ).toEqual([
        ['PLACED', 'done'],
        ['APPROVED', 'done'],
        ['DISPATCHED', 'done'],
        ['DELIVERED', 'done'],
      ]);
    });

    it('shows an explicit hold step with the note or a default caption', () => {
      const withNote = buildOrderTimeline(
        makeOrder({
          status: 'ON_HOLD',
          events: [
            { id: 'e1', fromStatus: null, toStatus: 'PLACED', note: null, actorRole: 'RETAILER', createdAt: '2026-12-17T10:00:00.000Z' },
            { id: 'e2', fromStatus: 'PLACED', toStatus: 'ON_HOLD', note: 'Confirm timing', actorRole: 'ADMIN', createdAt: '2026-12-17T11:00:00.000Z' },
          ],
        }),
      );
      expect(withNote.map((s) => [s.key, s.state])).toEqual([
        ['PLACED', 'done'],
        ['ON_HOLD', 'current'],
        ['APPROVED', 'pending'],
        ['DISPATCHED', 'pending'],
        ['DELIVERED', 'pending'],
      ]);
      expect(withNote[1].caption).toBe('Confirm timing');
      expect(buildOrderTimeline(makeOrder({ status: 'ON_HOLD' }))[1].caption).toBe('Our team is reviewing this order');
    });

    it('stops at a danger step when the order was cancelled', () => {
      const cancelled = buildOrderTimeline(makeOrder({ status: 'CANCELLED', cancelReason: 'Out of stock' }));
      expect(cancelled.map((s) => [s.key, s.state])).toEqual([
        ['PLACED', 'done'],
        ['CANCELLED', 'danger'],
      ]);
      expect(cancelled[1].caption).toBe('Out of stock');
      expect(buildOrderTimeline(makeOrder({ status: 'CANCELLED' }))[1].caption).toBe('Order cancelled');
    });
  });

  describe('paymentHint', () => {
    it('explains cash-on-delivery payment before and after collection', () => {
      expect(paymentHint(makeOrder({ paymentMethod: 'COD', total: 1300 }))).toBe(
        'Pay NPR 1,300 in cash to the delivery rider.',
      );
      expect(
        paymentHint(makeOrder({ paymentMethod: 'COD', total: 1300, codCollectedAt: '2026-12-17T16:00:00.000Z' })),
      ).toBe('Cash collected on delivery (NPR 1,300).');
    });

    it('explains when a credit order hits the khata', () => {
      for (const status of ['PLACED', 'APPROVED', 'ON_HOLD'] as const) {
        expect(paymentHint(makeOrder({ paymentMethod: 'CREDIT', status, total: 1300 }))).toBe(
          'NPR 1,300 will be added to your khata when the order is dispatched.',
        );
      }
      expect(paymentHint(makeOrder({ paymentMethod: 'CREDIT', status: 'DISPATCHED', total: 1300 }))).toBe(
        'NPR 1,300 has been added to your khata.',
      );
      expect(paymentHint(makeOrder({ paymentMethod: 'CREDIT', status: 'DELIVERED', total: 1300 }))).toBe(
        'NPR 1,300 has been added to your khata.',
      );
      expect(paymentHint(makeOrder({ paymentMethod: 'CREDIT', status: 'CANCELLED', total: 1300 }))).toBe(
        'This credit order was cancelled and was not added to your khata.',
      );
    });
  });

  it('ledger helpers prefer the note and fall back to readable labels', () => {
    expect(ledgerEntryLabel(makeEntry({ note: 'Credit sale — order DS-2026-000001' }))).toBe(
      'Credit sale — order DS-2026-000001',
    );
    expect(ledgerEntryLabel(makeEntry({ note: null, type: 'CREDIT' }))).toBe('Credit purchase');
    expect(ledgerEntryLabel(makeEntry({ note: null, type: 'PAYMENT' }))).toBe('Payment received');
    expect(ledgerEntryLabel(makeEntry({ note: null, type: 'ADJUSTMENT' }))).toBe('Adjustment');
    expect(ledgerEntryLabel(makeEntry({ note: '', type: 'CREDIT' }))).toBe('Credit purchase');

    expect(ledgerEntryKind(makeEntry({ type: 'CREDIT' }))).toBe('Credit sale');
    expect(ledgerEntryKind(makeEntry({ type: 'PAYMENT' }))).toBe('Payment received');
    expect(ledgerEntryKind(makeEntry({ type: 'ADJUSTMENT' }))).toBe('Adjustment');
  });
});
