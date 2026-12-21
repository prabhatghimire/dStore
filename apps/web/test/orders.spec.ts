import {
  buildOrderTimeline,
  ledgerEntryKind,
  ledgerEntryLabel,
  ORDER_FILTERS,
  ORDER_STATUS_LABELS,
  orderSummaryLine,
  paymentHint,
} from '../src/lib/orders';
import type { LedgerEntry, Order } from '../src/lib/types';

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: 'o1',
    orderNo: 'DS-0001',
    status: 'PLACED',
    paymentMethod: 'COD',
    subtotal: 1150,
    deliveryCharge: 100,
    total: 1250,
    itemCount: 3,
    notes: null,
    deliveryDate: null,
    cancelReason: null,
    codCollectedAt: null,
    dispatchedAt: null,
    deliveredAt: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  };
}

function ledger(overrides: Partial<LedgerEntry> = {}): LedgerEntry {
  return {
    id: 'l1',
    type: 'CREDIT',
    direction: 'DEBIT',
    amount: 500,
    balanceAfter: 1500,
    refType: 'ORDER',
    refId: 'o1',
    note: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  };
}

describe('order labels', () => {
  it('lists every status filter in shopkeeper order', () => {
    expect(ORDER_FILTERS.map((f) => f.key)).toEqual([
      'ALL',
      'PLACED',
      'APPROVED',
      'ON_HOLD',
      'DISPATCHED',
      'DELIVERED',
      'CANCELLED',
    ]);
    expect(ORDER_STATUS_LABELS.ON_HOLD).toBe('On hold');
  });

  it('summarises items and payment method', () => {
    expect(orderSummaryLine(order({ itemCount: 3, paymentMethod: 'COD' }))).toBe('3 items · Cash on Delivery');
    expect(orderSummaryLine(order({ totalQty: 1, paymentMethod: 'CREDIT' }))).toBe('1 item · Credit');
    expect(orderSummaryLine(order({ totalQty: 2, itemCount: 9 }))).toBe('2 items · Cash on Delivery');
  });
});

describe('buildOrderTimeline', () => {
  it('shows a new order as placed with the rest pending', () => {
    const timeline = buildOrderTimeline(order({ status: 'PLACED' }));
    expect(timeline.map((s) => s.key)).toEqual(['PLACED', 'APPROVED', 'DISPATCHED', 'DELIVERED']);
    expect(timeline.map((s) => s.state)).toEqual(['done', 'pending', 'pending', 'pending']);
    expect(timeline[0].caption).toBe('Order received');
  });

  it('marks the current step for approved and dispatched orders', () => {
    expect(buildOrderTimeline(order({ status: 'APPROVED' })).map((s) => s.state)).toEqual([
      'done',
      'current',
      'pending',
      'pending',
    ]);
    expect(buildOrderTimeline(order({ status: 'DISPATCHED' })).map((s) => s.state)).toEqual([
      'done',
      'done',
      'current',
      'pending',
    ]);
    expect(buildOrderTimeline(order({ status: 'DELIVERED' })).map((s) => s.state)).toEqual([
      'done',
      'done',
      'done',
      'done',
    ]);
  });

  it('trusts timestamps from events for older records', () => {
    const timeline = buildOrderTimeline(
      order({
        status: 'PLACED',
        events: [
          {
            id: 'e1',
            fromStatus: 'PLACED',
            toStatus: 'APPROVED',
            note: null,
            actorRole: 'ADMIN',
            createdAt: '2026-12-02T08:00:00.000Z',
          },
        ],
      }),
    );
    expect(timeline[1].state).toBe('done');
  });

  it('gives on-hold orders their own step with the office note', () => {
    const timeline = buildOrderTimeline(
      order({
        status: 'ON_HOLD',
        events: [
          {
            id: 'e1',
            fromStatus: 'PLACED',
            toStatus: 'ON_HOLD',
            note: 'Stock mismatch — please call the office.',
            actorRole: 'ADMIN',
            createdAt: '2026-12-02T08:00:00.000Z',
          },
        ],
      }),
    );
    expect(timeline.map((s) => s.key)).toEqual(['PLACED', 'ON_HOLD', 'APPROVED', 'DISPATCHED', 'DELIVERED']);
    expect(timeline[1]).toMatchObject({
      state: 'current',
      caption: 'Stock mismatch — please call the office.',
    });
  });

  it('falls back to a generic caption for on-hold orders without a note', () => {
    const timeline = buildOrderTimeline(order({ status: 'ON_HOLD' }));
    expect(timeline[1].caption).toBe('Our team is reviewing this order');
  });

  it('ends cancelled orders at the cancellation step', () => {
    const timeline = buildOrderTimeline(order({ status: 'CANCELLED', cancelReason: 'Shop requested it.' }));
    expect(timeline.map((s) => s.key)).toEqual(['PLACED', 'CANCELLED']);
    expect(timeline[1]).toMatchObject({ state: 'danger', caption: 'Shop requested it.' });
    expect(buildOrderTimeline(order({ status: 'CANCELLED' }))[1].caption).toBe('Order cancelled');
  });
});

describe('paymentHint', () => {
  it('explains cash on delivery before and after collection', () => {
    expect(paymentHint(order({ paymentMethod: 'COD', total: 1250 }))).toBe(
      'Pay NPR 1,250 in cash to the delivery rider.',
    );
    expect(
      paymentHint(order({ paymentMethod: 'COD', total: 1250, codCollectedAt: '2026-12-05T08:00:00.000Z' })),
    ).toBe('Cash collected on delivery (NPR 1,250).');
  });

  it('explains when credit is added to the khata', () => {
    const credit = (status: Order['status']) => paymentHint(order({ paymentMethod: 'CREDIT', status, total: 1250 }));
    expect(credit('PLACED')).toBe('NPR 1,250 will be added to your khata when the order is dispatched.');
    expect(credit('APPROVED')).toContain('will be added');
    expect(credit('ON_HOLD')).toContain('will be added');
    expect(credit('DISPATCHED')).toBe('NPR 1,250 has been added to your khata.');
    expect(credit('DELIVERED')).toBe('NPR 1,250 has been added to your khata.');
    expect(credit('CANCELLED')).toBe('This credit order was cancelled and was not added to your khata.');
  });
});

describe('ledger helpers', () => {
  it('prefers the office note as the label', () => {
    expect(ledgerEntryLabel(ledger({ note: 'Part payment by eSewa' }))).toBe('Part payment by eSewa');
  });

  it('falls back to labels per entry type', () => {
    expect(ledgerEntryLabel(ledger({ type: 'CREDIT' }))).toBe('Credit purchase');
    expect(ledgerEntryLabel(ledger({ type: 'PAYMENT' }))).toBe('Payment received');
    expect(ledgerEntryLabel(ledger({ type: 'ADJUSTMENT' }))).toBe('Adjustment');
  });

  it('describes the entry kind', () => {
    expect(ledgerEntryKind(ledger({ type: 'CREDIT' }))).toBe('Credit sale');
    expect(ledgerEntryKind(ledger({ type: 'PAYMENT' }))).toBe('Payment received');
    expect(ledgerEntryKind(ledger({ type: 'ADJUSTMENT' }))).toBe('Adjustment');
  });
});
