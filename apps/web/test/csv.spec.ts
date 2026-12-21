import { csvCell, ordersToCsv } from '../src/lib/csv';
import type { Order } from '../src/lib/types';

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: 'o1',
    orderNo: 'DS-2026-000001',
    status: 'PLACED',
    paymentMethod: 'COD',
    subtotal: 3950,
    deliveryCharge: 100,
    total: 4050,
    itemCount: 3,
    totalQty: 3,
    notes: null,
    deliveryDate: null,
    cancelReason: null,
    codCollectedAt: null,
    dispatchedAt: null,
    deliveredAt: null,
    createdAt: '2026-12-01T08:00:00',
    ...overrides,
  };
}

describe('csvCell', () => {
  it('leaves plain values alone', () => {
    expect(csvCell('DS-2026-000001')).toBe('DS-2026-000001');
    expect(csvCell(4050)).toBe('4050');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
  });

  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('Baneshwor, Kathmandu')).toBe('"Baneshwor, Kathmandu"');
    expect(csvCell('He said "ok"')).toBe('"He said ""ok"""');
    expect(csvCell('line 1\nline 2')).toBe('"line 1\nline 2"');
  });
});

describe('ordersToCsv', () => {
  it('always writes the header', () => {
    expect(ordersToCsv([])).toBe(
      'Order number,Placed on,Status,Payment,Items,Subtotal,Delivery,Total,Notes\n',
    );
  });

  it('writes one labelled row per order', () => {
    const csv = ordersToCsv([order(), order({ id: 'o2', orderNo: 'DS-2026-000002', status: 'DELIVERED', paymentMethod: 'CREDIT', totalQty: undefined, itemCount: 1 })]);
    const lines = csv.trim().split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe('DS-2026-000001,1 Dec 2026,Placed,Cash on Delivery,3,3950,100,4050,');
    expect(lines[2]).toBe('DS-2026-000002,1 Dec 2026,Delivered,Credit (Khata),1,3950,100,4050,');
  });

  it('quotes notes that contain separators', () => {
    const csv = ordersToCsv([order({ notes: 'Ring the bell, then "call".' })]);
    expect(csv).toContain(',"Ring the bell, then ""call""."\n');
  });
});
