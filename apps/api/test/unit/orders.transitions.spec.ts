import { OrderStatus } from '@prisma/client';
import { ORDER_TRANSITIONS } from '../../src/orders/orders.service';

const STATUSES: OrderStatus[] = ['PLACED', 'APPROVED', 'ON_HOLD', 'DISPATCHED', 'DELIVERED', 'CANCELLED'];

describe('order status machine', () => {
  it('defines a transition list for every status and only targets known statuses', () => {
    expect(Object.keys(ORDER_TRANSITIONS).sort()).toEqual([...STATUSES].sort());
    for (const targets of Object.values(ORDER_TRANSITIONS)) {
      for (const target of targets) expect(STATUSES).toContain(target);
    }
  });

  it('never offers a transition to the same status', () => {
    for (const [from, targets] of Object.entries(ORDER_TRANSITIONS)) {
      expect(targets).not.toContain(from);
    }
  });

  it('keeps DELIVERED and CANCELLED terminal', () => {
    expect(ORDER_TRANSITIONS.DELIVERED).toEqual([]);
    expect(ORDER_TRANSITIONS.CANCELLED).toEqual([]);
  });

  it('matches the documented shop flow', () => {
    expect(ORDER_TRANSITIONS.PLACED).toEqual(['APPROVED', 'ON_HOLD', 'CANCELLED']);
    expect(ORDER_TRANSITIONS.ON_HOLD).toEqual(['APPROVED', 'CANCELLED']);
    expect(ORDER_TRANSITIONS.APPROVED).toEqual(['DISPATCHED', 'CANCELLED']);
    expect(ORDER_TRANSITIONS.DISPATCHED).toEqual(['DELIVERED']);
  });

  it('only allows cancellation before dispatch', () => {
    for (const from of STATUSES) {
      const cancellable = ORDER_TRANSITIONS[from].includes('CANCELLED');
      expect(cancellable).toBe(['PLACED', 'ON_HOLD', 'APPROVED'].includes(from));
    }
  });
});
