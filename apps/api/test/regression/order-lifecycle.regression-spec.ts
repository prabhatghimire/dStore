import { OrderStatus } from '@prisma/client';
import { CreateOrderDto } from '../../src/orders/orders.dto';
import { PrismaService } from '../../src/prisma/prisma.service';
import {
  buildServices,
  connectCleanDb,
  seedAdmin,
  seedCatalog,
  seedRetailer,
  seedSettings,
} from '../helpers/fixtures';

/**
 * Regression guard for the shop order lifecycle frozen in docs/07-decisions-log.md:
 *  - PLACED -> APPROVED | ON_HOLD | CANCELLED
 *  - ON_HOLD -> APPROVED | CANCELLED
 *  - APPROVED -> DISPATCHED | CANCELLED
 *  - DISPATCHED -> DELIVERED
 *  - DELIVERED and CANCELLED are terminal
 *  - cancelling always needs a written reason
 *  - stock leaves the godown only at DISPATCHED, once, and atomically per order
 *
 * If one of these tests starts failing, a business rule changed — update the
 * decisions log and tell the shop owner before "fixing" the test.
 */
const STATUSES: OrderStatus[] = ['PLACED', 'APPROVED', 'ON_HOLD', 'DISPATCHED', 'DELIVERED', 'CANCELLED'];

const LABEL: Record<OrderStatus, string> = {
  PLACED: 'placed',
  APPROVED: 'approved',
  ON_HOLD: 'on hold',
  DISPATCHED: 'dispatched',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

const ALLOWED: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ['APPROVED', 'ON_HOLD', 'CANCELLED'],
  ON_HOLD: ['APPROVED', 'CANCELLED'],
  APPROVED: ['DISPATCHED', 'CANCELLED'],
  DISPATCHED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

const PATH: Record<OrderStatus, OrderStatus[]> = {
  PLACED: [],
  ON_HOLD: ['ON_HOLD'],
  APPROVED: ['APPROVED'],
  DISPATCHED: ['APPROVED', 'DISPATCHED'],
  DELIVERED: ['APPROVED', 'DISPATCHED', 'DELIVERED'],
  CANCELLED: ['CANCELLED'],
};

const CANCEL_NOTE = 'Customer changed mind';

describe('Order lifecycle regression', () => {
  let prisma: PrismaService;
  let svc: ReturnType<typeof buildServices>;
  let admin: Awaited<ReturnType<typeof seedAdmin>>;
  let retailer: Awaited<ReturnType<typeof seedRetailer>>;
  let productA: { id: string };
  let productM: { id: string };

  const place = (items: { productId: string; qty: number }[], paymentMethod: 'COD' | 'CREDIT' = 'COD') =>
    svc.orders.create(retailer.retailer.id, retailer.user.id, { paymentMethod, items } as CreateOrderDto);

  const buildOrder = async (status: OrderStatus) => {
    const order = await place([{ productId: productA.id, qty: 2 }]);
    for (const next of PATH[status]) {
      await svc.orders.changeStatus(
        order.id,
        { status: next, note: next === 'CANCELLED' ? CANCEL_NOTE : undefined },
        admin.actor,
      );
    }
    return order;
  };

  const stockOf = async (productId: string) =>
    Number((await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stockQty);

  beforeAll(async () => {
    prisma = await connectCleanDb();
    svc = buildServices(prisma);
    admin = await seedAdmin(prisma);
    await seedSettings(svc.settings);
    const catalog = await seedCatalog(prisma);
    productA = catalog.productA;
    productM = catalog.productM;
    retailer = await seedRetailer(prisma, {
      phone: '9902000001',
      shopName: 'Lifecycle Store',
      creditLimit: 100000,
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.ledgerEntry.deleteMany({});
    await prisma.payment.deleteMany({});
    await prisma.orderEvent.deleteMany({});
    await prisma.orderItem.deleteMany({});
    await prisma.order.deleteMany({});
    await prisma.stockMovement.deleteMany({});
    await prisma.retailer.update({ where: { id: retailer.retailer.id }, data: { outstanding: 0 } });
    await prisma.product.update({ where: { id: productA.id }, data: { stockQty: 100 } });
    await prisma.product.update({ where: { id: productM.id }, data: { stockQty: 10 } });
  });

  describe('transition matrix', () => {
    it('allows exactly the documented moves and rejects every other pair with the documented message', async () => {
      for (const from of STATUSES) {
        for (const to of STATUSES) {
          const order = await buildOrder(from);
          const attempt = svc.orders.changeStatus(
            order.id,
            { status: to, note: to === 'CANCELLED' ? CANCEL_NOTE : undefined },
            admin.actor,
          );

          if (from === to) {
            await expect(attempt).rejects.toThrow(`This order is already ${LABEL[to]}.`);
          } else if (!ALLOWED[from].includes(to)) {
            await expect(attempt).rejects.toThrow(
              `An order that is ${LABEL[from]} cannot be moved to ${LABEL[to]}.`,
            );
          } else {
            const updated = await attempt;
            expect(updated.status).toBe(to);
          }

          const row = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
          expect(row.status).toBe(ALLOWED[from].includes(to) && from !== to ? to : from);
        }
      }
    });

    it('keeps DELIVERED and CANCELLED terminal even when a valid reason is supplied', async () => {
      for (const terminal of ['DELIVERED', 'CANCELLED'] as const) {
        for (const to of STATUSES) {
          const order = await buildOrder(terminal);
          const eventsBefore = await prisma.orderEvent.count({ where: { orderId: order.id } });
          const message =
            to === terminal
              ? `This order is already ${LABEL[to]}.`
              : `An order that is ${LABEL[terminal]} cannot be moved to ${LABEL[to]}.`;
          await expect(
            svc.orders.changeStatus(order.id, { status: to, note: 'Trying to reopen' }, admin.actor),
          ).rejects.toThrow(message);
          expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe(terminal);
          expect(await prisma.orderEvent.count({ where: { orderId: order.id } })).toBe(eventsBefore);
        }
      }
    });

    it('rejects a missing status change for unknown orders', async () => {
      await expect(
        svc.orders.changeStatus('00000000-0000-4000-8000-000000000000', { status: 'APPROVED' }, admin.actor),
      ).rejects.toThrow('Order not found');
    });
  });

  describe('audit trail', () => {
    it('records every step with actor role, default note and timestamps', async () => {
      const order = await place([{ productId: productA.id, qty: 2 }]);
      expect(order.events).toHaveLength(1);
      expect(order.events[0]).toMatchObject({
        fromStatus: null,
        toStatus: 'PLACED',
        note: 'Order placed',
        actorRole: 'RETAILER',
      });

      const onHold = await svc.orders.changeStatus(
        order.id,
        { status: 'ON_HOLD', note: '  Confirm delivery timing  ' },
        admin.actor,
      );
      expect(onHold.events.map((e: any) => [e.fromStatus, e.toStatus, e.note, e.actorRole])).toEqual([
        [null, 'PLACED', 'Order placed', 'RETAILER'],
        ['PLACED', 'ON_HOLD', 'Confirm delivery timing', 'ADMIN'],
      ]);
      expect(onHold.dispatchedAt).toBeNull();
      expect(onHold.deliveredAt).toBeNull();
      expect(onHold.cancelReason).toBeNull();

      const approved = await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      expect(approved.events.map((e: any) => [e.fromStatus, e.toStatus, e.note, e.actorRole]).at(-1)).toEqual([
        'ON_HOLD',
        'APPROVED',
        'Order approved',
        'ADMIN',
      ]);
      const dispatched = await svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor);
      expect(dispatched.dispatchedAt).toBeTruthy();
      expect(dispatched.deliveredAt).toBeNull();

      const delivered = await svc.orders.changeStatus(order.id, { status: 'DELIVERED' }, admin.actor);
      expect(delivered.deliveredAt).toBeTruthy();
      expect(delivered.events.map((e: any) => `${e.fromStatus}->${e.toStatus}:${e.note}`)).toEqual([
        'null->PLACED:Order placed',
        'PLACED->ON_HOLD:Confirm delivery timing',
        'ON_HOLD->APPROVED:Order approved',
        'APPROVED->DISPATCHED:Order dispatched',
        'DISPATCHED->DELIVERED:Order delivered',
      ]);
      expect(delivered.cancelReason).toBeNull();
    });

    it('refuses cancellation without a written reason and leaves the order untouched', async () => {
      for (const note of [undefined, '', '   ']) {
        const order = await place([{ productId: productA.id, qty: 2 }]);
        await expect(
          svc.orders.changeStatus(order.id, { status: 'CANCELLED', note }, admin.actor),
        ).rejects.toThrow('Please give a reason for cancelling this order.');
        const row = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
        expect(row.status).toBe('PLACED');
        expect(row.cancelReason).toBeNull();
        expect(await prisma.orderEvent.count({ where: { orderId: order.id } })).toBe(1);
      }
    });

    it('stores the cancellation reason on the order and event for every cancellable status', async () => {
      for (const from of ['PLACED', 'ON_HOLD', 'APPROVED'] as const) {
        const order = await buildOrder(from);
        const stockBefore = await stockOf(productA.id);
        const ledgerBefore = await prisma.ledgerEntry.count();

        const cancelled = await svc.orders.changeStatus(
          order.id,
          { status: 'CANCELLED', note: '  Shop closed for the day  ' },
          admin.actor,
        );
        expect(cancelled.status).toBe('CANCELLED');
        expect(cancelled.cancelReason).toBe('Shop closed for the day');
        expect(cancelled.events.at(-1)).toMatchObject({
          fromStatus: from,
          toStatus: 'CANCELLED',
          note: 'Shop closed for the day',
          actorRole: 'ADMIN',
        });
        expect(cancelled.dispatchedAt).toBeNull();
        expect(cancelled.cancelReason).not.toBe(CANCEL_NOTE);

        // Cancelling before dispatch never touches stock or the khata.
        expect(await stockOf(productA.id)).toBe(stockBefore);
        expect(await prisma.ledgerEntry.count()).toBe(ledgerBefore);
        expect(await prisma.stockMovement.count({ where: { refId: order.id } })).toBe(0);
      }
    });

    it('keeps credit orders off the khata when cancelled before dispatch', async () => {
      const order = await place([{ productId: productA.id, qty: 2 }], 'CREDIT');
      await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      expect((await svc.khata.getStatement(retailer.retailer.id)).pendingCredit).toBe(1300);

      await svc.orders.changeStatus(order.id, { status: 'CANCELLED', note: 'Buyer cancelled' }, admin.actor);
      const statement = await svc.khata.getStatement(retailer.retailer.id);
      expect(statement).toMatchObject({ balance: 0, pendingCredit: 0, availableCredit: 100000 });
      expect(await prisma.ledgerEntry.count()).toBe(0);
      expect(await stockOf(productA.id)).toBe(100);
    });
  });

  describe('stock movement at dispatch', () => {
    it('deducts stock once at DISPATCHED with an ORDER_OUT movement and not again at DELIVERED', async () => {
      const order = await place([{ productId: productA.id, qty: 2 }]);
      expect(await stockOf(productA.id)).toBe(100);
      await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      expect(await stockOf(productA.id)).toBe(100);

      await svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor);
      expect(await stockOf(productA.id)).toBe(98);
      const movements = await prisma.stockMovement.findMany({ where: { refType: 'ORDER', refId: order.id } });
      expect(movements).toHaveLength(1);
      expect(movements[0]).toMatchObject({
        productId: productA.id,
        type: 'ORDER_OUT',
        qtyChange: -2,
        note: `Order ${order.orderNo}`,
        createdById: admin.user.id,
      });

      await svc.orders.changeStatus(order.id, { status: 'DELIVERED' }, admin.actor);
      expect(await stockOf(productA.id)).toBe(98);
      expect(await prisma.stockMovement.count({ where: { refId: order.id } })).toBe(1);
    });

    it('rejects dispatch atomically when any line is short and leaves the order APPROVED', async () => {
      const order = await place([
        { productId: productA.id, qty: 2 },
        { productId: productM.id, qty: 3 },
      ]);
      expect(order.total).toBe(1900); // 2x600 + 3x200 + 100 delivery
      await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      await prisma.product.update({ where: { id: productM.id }, data: { stockQty: 2 } });

      await expect(svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor)).rejects.toThrow(
        'Not enough stock for Int MOQ Item: available 2, needed 3. Adjust stock or keep the order on hold.',
      );

      // Nothing moved: the earlier line was not deducted, no event, no ledger, no timestamp.
      expect(await stockOf(productA.id)).toBe(100);
      expect(await stockOf(productM.id)).toBe(2);
      const row = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(row.status).toBe('APPROVED');
      expect(row.dispatchedAt).toBeNull();
      expect(row.cancelReason).toBeNull();
      expect(await prisma.stockMovement.count({ where: { refId: order.id } })).toBe(0);
      expect(await prisma.ledgerEntry.count()).toBe(0);
      expect((await prisma.orderEvent.findMany({ where: { orderId: order.id } })).map((e) => e.toStatus)).toEqual([
        'PLACED',
        'APPROVED',
      ]);

      // Restocking lets the same order go out.
      await prisma.product.update({ where: { id: productM.id }, data: { stockQty: 3 } });
      const dispatched = await svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor);
      expect(dispatched.status).toBe('DISPATCHED');
      expect(await stockOf(productA.id)).toBe(98);
      expect(await stockOf(productM.id)).toBe(0);
      expect(await prisma.stockMovement.count({ where: { refId: order.id } })).toBe(2);
    });

    it('does not reserve stock while an order waits on hold', async () => {
      const order = await place([{ productId: productA.id, qty: 2 }]);
      await svc.orders.changeStatus(order.id, { status: 'ON_HOLD' }, admin.actor);
      expect(await stockOf(productA.id)).toBe(100);
      await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      expect(await stockOf(productA.id)).toBe(100);
      await svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor);
      expect(await stockOf(productA.id)).toBe(98);
    });
  });
});
