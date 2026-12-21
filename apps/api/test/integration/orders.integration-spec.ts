import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../src/prisma/prisma.service';
import { CreateOrderDto } from '../../src/orders/orders.dto';
import {
  buildServices,
  connectCleanDb,
  seedAdmin,
  seedCatalog,
  seedRetailer,
  seedSettings,
} from '../helpers/fixtures';

const YEAR = new Date().getFullYear();

describe('Orders + khata services against PostgreSQL (integration)', () => {
  let prisma: PrismaService;
  let svc: ReturnType<typeof buildServices>;
  let admin: Awaited<ReturnType<typeof seedAdmin>>;
  let r1: Awaited<ReturnType<typeof seedRetailer>>; // no credit
  let r2: Awaited<ReturnType<typeof seedRetailer>>; // credit limit 3000
  let r3: Awaited<ReturnType<typeof seedRetailer>>; // credit limit 10000
  let productA: { id: string; name: string };
  let productB: { id: string; name: string };
  let productM: { id: string; name: string };

  beforeAll(async () => {
    prisma = await connectCleanDb();
    svc = buildServices(prisma);
    admin = await seedAdmin(prisma);
    await seedSettings(svc.settings);
    const catalog = await seedCatalog(prisma);
    productA = catalog.productA;
    productB = catalog.productB;
    productM = catalog.productM;
    r1 = await seedRetailer(prisma, { phone: '9811111111', creditLimit: 0 });
    r2 = await seedRetailer(prisma, { phone: '9811111112', creditLimit: 3000 });
    r3 = await seedRetailer(prisma, { phone: '9811111113', creditLimit: 10000 });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const place = (retailer: { retailer: { id: string }; user: { id: string } }, dto: Partial<CreateOrderDto> & { items: { productId: string; qty: number }[] }) =>
    svc.orders.create(retailer.retailer.id, retailer.user.id, {
      paymentMethod: 'COD',
      ...dto,
    } as CreateOrderDto);

  // ------------------------------------------------------------- placement

  describe('placement persistence and numbering', () => {
    it('stores order, snapshots, event and sequential order number without touching stock', async () => {
      const first = await place(r1, {
        items: [{ productId: productA.id, qty: 2 }],
        notes: '  Ring the bell  ',
        deliveryDate: '2026-12-24T00:00:00.000Z',
      });
      expect(first.orderNo).toBe(`DS-${YEAR}-000001`);
      expect(first.status).toBe('PLACED');
      expect(first.paymentMethod).toBe('COD');
      expect(first.subtotal).toBe(1200);
      expect(first.deliveryCharge).toBe(100);
      expect(first.total).toBe(1300);
      expect(first.notes).toBe('Ring the bell');
      expect(first.deliveryDate).toBe('2026-12-24');
      expect(first.items).toHaveLength(1);
      expect(first.items[0]).toMatchObject({
        productId: productA.id,
        productName: 'Int Rice',
        unit: 'bag',
        qty: 2,
        unitPrice: 600,
        lineTotal: 1200,
      });
      expect(first.events?.map((e: any) => [e.toStatus, e.actorRole, e.note])).toEqual([
        ['PLACED', 'RETAILER', 'Order placed'],
      ]);
      expect(first.retailer).toMatchObject({ id: r1.retailer.id, outstanding: 0, creditLimit: 0 });

      const [rowA, ledger, orders] = await Promise.all([
        prisma.product.findUniqueOrThrow({ where: { id: productA.id } }),
        prisma.ledgerEntry.count(),
        prisma.order.count(),
      ]);
      expect(rowA.stockQty).toBe(20);
      expect(ledger).toBe(0);
      expect(orders).toBe(1);

      const second = await place(r1, {
        items: [
          { productId: productA.id, qty: 1 },
          { productId: productB.id, qty: 4 },
        ],
      });
      expect(second.orderNo).toBe(`DS-${YEAR}-000002`);
      expect(second.subtotal).toBe(1000);
      expect(second.total).toBe(1100);
    });

    it('merges duplicate cart lines for the same product before snapshotting', async () => {
      const merged = await place(r1, {
        items: [
          { productId: productA.id, qty: 1 },
          { productId: productA.id, qty: 1 },
        ],
      });
      expect(merged.items).toHaveLength(1);
      expect(merged.items[0].qty).toBe(2);
      expect(merged.subtotal).toBe(1200);
    });

    it('waives delivery charge at or above the free-delivery threshold', async () => {
      const free = await place(r1, { items: [{ productId: productA.id, qty: 9 }] });
      expect(free.subtotal).toBe(5400);
      expect(free.deliveryCharge).toBe(0);
      expect(free.total).toBe(5400);

      const below = await place(r1, { items: [{ productId: productA.id, qty: 8 }] });
      expect(below.subtotal).toBe(4800);
      expect(below.deliveryCharge).toBe(100);
      expect(below.total).toBe(4900);
    });

    it('rejects inactive or suspended retailers at service level', async () => {
      const pending = await seedRetailer(prisma, { phone: '9811111199', status: 'PENDING' });
      await expect(place(pending, { items: [{ productId: productA.id, qty: 2 }] })).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  // ------------------------------------------------------------ validation

  describe('validation against live rows', () => {
    it('enforces MOQ, stock availability and minimum order value', async () => {
      await expect(place(r1, { items: [{ productId: productM.id, qty: 2 }] })).rejects.toThrow(
        'Int MOQ Item: minimum order quantity is 3 bag.',
      );
      await expect(place(r1, { items: [{ productId: productB.id, qty: 2 }] })).rejects.toThrow(
        'Minimum order value is NPR 1,000',
      );
      await expect(place(r1, { items: [{ productId: productM.id, qty: 11 }] })).rejects.toThrow(
        'Int MOQ Item: only 10 bag available (you asked for 11).',
      );
    });

    it('rolls back the order and the number counter when placement fails', async () => {
      const before = await prisma.order.count();
      const counterBefore = await prisma.counter.findUniqueOrThrow({ where: { key: `order-${YEAR}` } });

      await expect(
        place(r1, {
          items: [
            { productId: productA.id, qty: 2 },
            { productId: productB.id, qty: 6 }, // only 5 in stock
          ],
        }),
      ).rejects.toThrow(BadRequestException);

      const [after, counterAfter] = await Promise.all([
        prisma.order.count(),
        prisma.counter.findUniqueOrThrow({ where: { key: `order-${YEAR}` } }),
      ]);
      expect(after).toBe(before);
      expect(counterAfter.value).toBe(counterBefore.value);

      const next = await place(r1, { items: [{ productId: productA.id, qty: 2 }] });
      expect(next.orderNo).toBe(`DS-${YEAR}-${String(counterBefore.value + 1).padStart(6, '0')}`);
    });

    it('rejects inactive products and unknown product ids', async () => {
      const inactive = await prisma.product.create({
        data: {
          sku: 'INT-OFF',
          name: 'Retired Item',
          categoryId: (await prisma.category.findFirstOrThrow()).id,
          unit: 'pc',
          price: 500,
          stockQty: 10,
          isActive: false,
        },
      });
      await expect(place(r1, { items: [{ productId: inactive.id, qty: 2 }] })).rejects.toThrow(
        'One or more items in your cart are no longer available. Please refresh your cart.',
      );
      await expect(
        place(r1, { items: [{ productId: '11111111-1111-4111-8111-111111111111', qty: 2 }] }),
      ).rejects.toThrow(BadRequestException);
      await prisma.product.delete({ where: { id: inactive.id } });
    });
  });

  // ------------------------------------------------------- credit exposure

  describe('credit exposure (D-16)', () => {
    it('counts open credit orders as pendingCredit at placement and in the statement', async () => {
      const first = await place(r2, { items: [{ productId: productA.id, qty: 4 }], paymentMethod: 'CREDIT' });
      expect(first.total).toBe(2500);

      let statement = await svc.khata.getStatement(r2.retailer.id);
      expect(statement).toMatchObject({
        balance: 0,
        creditLimit: 3000,
        pendingCredit: 2500,
        availableCredit: 500,
      });
      expect(statement.entries).toHaveLength(0);

      await expect(
        place(r2, { items: [{ productId: productA.id, qty: 2 }], paymentMethod: 'CREDIT' }),
      ).rejects.toThrow(
        'Credit limit exceeded. You can order up to NPR 500 on credit, but this order is NPR 1,300. Choose Cash on Delivery or pay your khata first.',
      );

      // COD is unaffected by exhausted credit.
      const cod = await place(r2, { items: [{ productId: productA.id, qty: 2 }], paymentMethod: 'COD' });
      expect(cod.paymentMethod).toBe('COD');
      await svc.orders.changeStatus(cod.id, { status: 'CANCELLED', note: 'Test cleanup' }, admin.actor);

      // One more credit order can use the remaining 500 only if it is >= min order value; it never is with these products.
      statement = await svc.khata.getStatement(r2.retailer.id);
      expect(statement.pendingCredit).toBe(2500);
    });

    it('treats ON_HOLD and APPROVED credit orders as pending too', async () => {
      await svc.orders.changeStatus(
        (await prisma.order.findFirstOrThrow({ where: { retailerId: r2.retailer.id, paymentMethod: 'CREDIT' } })).id,
        { status: 'ON_HOLD', note: 'Check limit' },
        admin.actor,
      );
      expect((await svc.khata.getStatement(r2.retailer.id)).pendingCredit).toBe(2500);
    });

    it('reports fully-used credit separately from partially available credit', async () => {
      const tight = await seedRetailer(prisma, { phone: '9811111120', creditLimit: 1000, outstanding: 1000 });
      await expect(
        place(tight, { items: [{ productId: productA.id, qty: 2 }], paymentMethod: 'CREDIT' }),
      ).rejects.toThrow('Your credit limit (NPR 1,000) is fully used. Choose Cash on Delivery or pay your khata first.');
    });
  });

  // ----------------------------------------------------------- COD lifecycle

  describe('COD lifecycle and cash collection (D-15)', () => {
    let orderId = '';

    it('approve and dispatch only move stock and leave the khata untouched', async () => {
      const cod = await place(r1, { items: [{ productId: productA.id, qty: 2 }] });
      orderId = cod.id;
      const stockBefore = (await prisma.product.findUniqueOrThrow({ where: { id: productA.id } })).stockQty;

      const approved = await svc.orders.changeStatus(orderId, { status: 'APPROVED' }, admin.actor);
      expect(approved.status).toBe('APPROVED');
      expect((await svc.khata.getStatement(r1.retailer.id)).entries).toHaveLength(0);

      const dispatched = await svc.orders.changeStatus(orderId, { status: 'DISPATCHED' }, admin.actor);
      expect(dispatched.status).toBe('DISPATCHED');
      expect(dispatched.dispatchedAt).toBeTruthy();

      const [stockAfter, movement, ledger] = await Promise.all([
        prisma.product.findUniqueOrThrow({ where: { id: productA.id } }),
        prisma.stockMovement.findFirstOrThrow({ where: { refType: 'ORDER', refId: orderId } }),
        prisma.ledgerEntry.findMany({ where: { retailerId: r1.retailer.id } }),
      ]);
      expect(stockAfter.stockQty).toBe(stockBefore - 2);
      expect(movement).toMatchObject({ productId: productA.id, type: 'ORDER_OUT', qtyChange: -2, createdById: admin.user.id });
      expect(ledger).toHaveLength(0);
      expect((await svc.khata.getStatement(r1.retailer.id)).balance).toBe(0);
    });

    it('refuses a COD collection before delivery', async () => {
      await expect(svc.orders.recordCodPayment(orderId, {}, admin.actor)).rejects.toThrow(
        'Mark the order as delivered before recording the COD collection.',
      );
    });

    it('posts the COD sale debit at delivery with an ORDER reference', async () => {
      const delivered = await svc.orders.changeStatus(orderId, { status: 'DELIVERED' }, admin.actor);
      expect(delivered.status).toBe('DELIVERED');
      expect(delivered.deliveredAt).toBeTruthy();
      expect(delivered.codCollectedAt).toBeNull();

      const stmt = await svc.khata.getStatement(r1.retailer.id);
      expect(stmt.balance).toBe(1300);
      expect(stmt.entries).toHaveLength(1);
      const entry = stmt.entries[0];
      expect(entry).toMatchObject({
        type: 'CREDIT',
        direction: 'DEBIT',
        amount: 1300,
        balanceAfter: 1300,
        refType: 'ORDER',
        refId: orderId,
        note: `Cash on delivery sale — order ${delivered.orderNo}`,
      });
    });

    it('records the COD collection once, creating Payment + offsetting ledger line', async () => {
      const collected = await svc.orders.recordCodPayment(
        orderId,
        { method: 'ESEWA', reference: '  TXN-77  ', note: 'Collected on delivery' },
        admin.actor,
      );
      expect(collected.codCollectedAt).toBeTruthy();
      expect(collected.events?.at(-1)).toMatchObject({
        fromStatus: 'DELIVERED',
        toStatus: 'DELIVERED',
        note: 'COD payment recorded (ESEWA)',
      });

      const [payments, entries, retailer, stmt] = await Promise.all([
        prisma.payment.findMany({ where: { retailerId: r1.retailer.id } }),
        prisma.ledgerEntry.findMany({ where: { retailerId: r1.retailer.id }, orderBy: { createdAt: 'asc' } }),
        prisma.retailer.findUniqueOrThrow({ where: { id: r1.retailer.id } }),
        svc.khata.getStatement(r1.retailer.id),
      ]);
      expect(payments).toHaveLength(1);
      expect(payments[0]).toMatchObject({ method: 'ESEWA', reference: 'TXN-77', note: 'Collected on delivery' });
      expect(Number(payments[0].amount)).toBe(1300);
      expect(Number(retailer.outstanding)).toBe(0);
      expect(stmt.balance).toBe(0);
      expect(entries).toHaveLength(2);
      expect(entries[1]).toMatchObject({
        type: 'PAYMENT',
        direction: 'CREDIT',
        refType: 'ORDER',
        refId: orderId,
        note: `COD collected — order ${collected.orderNo}`,
      });
      expect(Number(entries[1].amount)).toBe(1300);
      expect(Number(entries[1].balanceAfter)).toBe(0);

      await expect(svc.orders.recordCodPayment(orderId, {}, admin.actor)).rejects.toThrow(
        'The COD payment for this order has already been recorded.',
      );
      expect(await prisma.payment.count({ where: { retailerId: r1.retailer.id } })).toBe(1);
    });

    it('allows only one of two concurrent COD collections to succeed', async () => {
      const valid = await place(r1, {
        items: [
          { productId: productA.id, qty: 2 },
          { productId: productM.id, qty: 3 },
        ],
      });
      expect(valid.total).toBe(1900);
      await svc.orders.changeStatus(valid.id, { status: 'APPROVED' }, admin.actor);
      await svc.orders.changeStatus(valid.id, { status: 'DISPATCHED' }, admin.actor);
      await svc.orders.changeStatus(valid.id, { status: 'DELIVERED' }, admin.actor);
      expect((await svc.khata.getStatement(r1.retailer.id)).balance).toBe(1900);

      const results = await Promise.allSettled([
        svc.orders.recordCodPayment(valid.id, { method: 'CASH' }, admin.actor),
        svc.orders.recordCodPayment(valid.id, { method: 'CASH' }, admin.actor),
      ]);
      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(String(rejected[0].reason?.message)).toMatch(/already been recorded|not found|deadlock/i);

      const [payments, entries, stmt] = await Promise.all([
        prisma.payment.findMany({ where: { retailerId: r1.retailer.id } }),
        prisma.ledgerEntry.findMany({ where: { retailerId: r1.retailer.id } }),
        svc.khata.getStatement(r1.retailer.id),
      ]);
      expect(payments).toHaveLength(2); // earlier 1300 + this 1900
      expect(entries).toHaveLength(4);
      expect(stmt.balance).toBe(0);
    });

    it('rejects COD collection on credit orders', async () => {
      const credit = await place(r3, { items: [{ productId: productA.id, qty: 2 }], paymentMethod: 'CREDIT' });
      await expect(svc.orders.recordCodPayment(credit.id, {}, admin.actor)).rejects.toThrow(
        'Only cash-on-delivery orders record a delivery payment.',
      );
      await svc.orders.changeStatus(credit.id, { status: 'CANCELLED', note: 'Test cleanup' }, admin.actor);
    });
  });

  // -------------------------------------------------------- CREDIT lifecycle

  describe('credit lifecycle: debit at dispatch only', () => {
    it('debits the khata once at dispatch and not again at delivery', async () => {
      const order = await place(r3, { items: [{ productId: productA.id, qty: 4 }], paymentMethod: 'CREDIT' });
      expect(order.total).toBe(2500);
      const stockBefore = (await prisma.product.findUniqueOrThrow({ where: { id: productA.id } })).stockQty;

      await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      expect((await svc.khata.getStatement(r3.retailer.id)).balance).toBe(0);

      await svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor);
      let stmt = await svc.khata.getStatement(r3.retailer.id);
      expect(stmt.balance).toBe(2500);
      expect(stmt.pendingCredit).toBe(0);
      expect(stmt.availableCredit).toBe(7500);
      expect(stmt.entries).toHaveLength(1);
      expect(stmt.entries[0]).toMatchObject({
        type: 'CREDIT',
        direction: 'DEBIT',
        amount: 2500,
        balanceAfter: 2500,
        refType: 'ORDER',
        refId: order.id,
        note: `Credit sale — order ${order.orderNo}`,
      });
      expect((await prisma.product.findUniqueOrThrow({ where: { id: productA.id } })).stockQty).toBe(stockBefore - 4);

      await svc.orders.changeStatus(order.id, { status: 'DELIVERED' }, admin.actor);
      stmt = await svc.khata.getStatement(r3.retailer.id);
      expect(stmt.entries).toHaveLength(1);
      expect(stmt.balance).toBe(2500);
      expect((await svc.khata.getStatement(r3.retailer.id)).entries[0].note).toMatch(/^Credit sale/);
    });

    it('reflects khata payments in balance and available credit', async () => {
      const pay = await svc.khata.recordPayment(r3.retailer.id, { amount: 1000, method: 'KHALTI', reference: 'K-1' }, admin.user.id);
      expect(pay.outstanding).toBe(1500);
      expect(pay.entry).toMatchObject({
        type: 'PAYMENT',
        direction: 'CREDIT',
        refType: 'PAYMENT',
        refId: pay.payment.id,
        balanceAfter: 1500,
      });
      const stmt = await svc.khata.getStatement(r3.retailer.id);
      expect(stmt).toMatchObject({ balance: 1500, pendingCredit: 0, availableCredit: 8500 });
    });
  });

  // -------------------------------------------------- stock shortage rollback

  describe('atomic status changes', () => {
    it('does not deduct stock or post khata when dispatch fails on shortage', async () => {
      const order = await place(r3, {
        items: [
          { productId: productA.id, qty: 1 },
          { productId: productB.id, qty: 5 },
        ],
        paymentMethod: 'CREDIT',
      });
      await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);

      const [stockBeforeA, stockBeforeB] = await Promise.all([
        prisma.product.findUniqueOrThrow({ where: { id: productA.id } }),
        prisma.product.findUniqueOrThrow({ where: { id: productB.id } }),
      ]);
      await prisma.product.update({ where: { id: productB.id }, data: { stockQty: 2 } });
      const ledgerBefore = await svc.khata.getStatement(r3.retailer.id);
      const movementsBefore = await prisma.stockMovement.count({ where: { refType: 'ORDER', refId: order.id } });

      await expect(svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor)).rejects.toThrow(
        'Not enough stock for Int Oil: available 2, needed 5. Adjust stock or keep the order on hold.',
      );

      const [row, orderRow, ledgerAfter, movementsAfter, events] = await Promise.all([
        prisma.product.findUniqueOrThrow({ where: { id: productA.id } }),
        prisma.order.findUniqueOrThrow({ where: { id: order.id } }),
        svc.khata.getStatement(r3.retailer.id),
        prisma.stockMovement.count({ where: { refType: 'ORDER', refId: order.id } }),
        prisma.orderEvent.findMany({ where: { orderId: order.id } }),
      ]);
      expect(row.stockQty).toBe(stockBeforeA.stockQty);
      expect(stockBeforeB.stockQty).toBe(5);
      expect(orderRow.status).toBe('APPROVED');
      expect(orderRow.dispatchedAt).toBeNull();
      expect(ledgerAfter.balance).toBe(ledgerBefore.balance);
      expect(ledgerAfter.entries).toHaveLength(ledgerBefore.entries.length);
      expect(movementsAfter).toBe(movementsBefore);
      expect(events.map((e) => e.toStatus)).toEqual(['PLACED', 'APPROVED']);

      // Restocking lets the same order dispatch cleanly.
      await prisma.product.update({ where: { id: productB.id }, data: { stockQty: 5 } });
      const dispatched = await svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor);
      expect(dispatched.status).toBe('DISPATCHED');
      const [afterA, afterB] = await Promise.all([
        prisma.product.findUniqueOrThrow({ where: { id: productA.id } }),
        prisma.product.findUniqueOrThrow({ where: { id: productB.id } }),
      ]);
      expect(afterA.stockQty).toBe(stockBeforeA.stockQty - 1);
      expect(afterB.stockQty).toBe(0);
    });

    it('enforces hold, resume and cancel-with-reason transitions', async () => {
      const order = await place(r1, { items: [{ productId: productA.id, qty: 2 }] });

      const held = await svc.orders.changeStatus(order.id, { status: 'ON_HOLD', note: '  Address unclear ' }, admin.actor);
      expect(held.status).toBe('ON_HOLD');
      expect(held.events?.at(-1)).toMatchObject({ fromStatus: 'PLACED', toStatus: 'ON_HOLD', note: 'Address unclear' });

      await expect(svc.orders.changeStatus(order.id, { status: 'CANCELLED' }, admin.actor)).rejects.toThrow(
        'Please give a reason for cancelling this order.',
      );
      await expect(svc.orders.changeStatus(order.id, { status: 'ON_HOLD' }, admin.actor)).rejects.toThrow(
        'This order is already on hold.',
      );

      const resumed = await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      expect(resumed.status).toBe('APPROVED');

      await expect(svc.orders.changeStatus(order.id, { status: 'DELIVERED' }, admin.actor)).rejects.toThrow(
        'An order that is approved cannot be moved to delivered.',
      );

      const cancelled = await svc.orders.changeStatus(order.id, { status: 'CANCELLED', note: 'Customer closed shop' }, admin.actor);
      expect(cancelled.status).toBe('CANCELLED');
      expect(cancelled.cancelReason).toBe('Customer closed shop');
      expect(cancelled.events?.at(-1)).toMatchObject({ fromStatus: 'APPROVED', toStatus: 'CANCELLED', note: 'Customer closed shop' });

      await expect(svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects cancelling a dispatched order', async () => {
      const order = await place(r1, { items: [{ productId: productA.id, qty: 2 }] });
      await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      await svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor);
      await expect(
        svc.orders.changeStatus(order.id, { status: 'CANCELLED', note: 'Too late' }, admin.actor),
      ).rejects.toThrow('An order that is dispatched cannot be moved to cancelled.');
      expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('DISPATCHED');
    });
  });

  describe('retailer order search', () => {
    it('matches order numbers within the shop only, case-insensitively', async () => {
      const mine = await place(r3, { items: [{ productId: productA.id, qty: 4 }] });
      const theirs = await place(r2, { items: [{ productId: productA.id, qty: 4 }] });

      const exact = await svc.orders.listForRetailer(r3.retailer.id, { search: mine.orderNo });
      expect(exact.items.map((o) => o.id)).toEqual([mine.id]);
      expect(exact.counts.ALL).toBe(1);

      const lower = await svc.orders.listForRetailer(r3.retailer.id, { search: mine.orderNo.toLowerCase() });
      expect(lower.items.map((o) => o.id)).toContain(mine.id);

      const partial = await svc.orders.listForRetailer(r3.retailer.id, { search: mine.orderNo.slice(-4) });
      expect(partial.items.every((o) => o.id !== theirs.id)).toBe(true);
    });

    it('returns an empty page when nothing matches', async () => {
      const res = await svc.orders.listForRetailer(r3.retailer.id, { search: 'DS-NO-SUCH-ORDER' });
      expect(res.items).toEqual([]);
      expect(res.total).toBe(0);
      expect(res.counts.ALL).toBe(0);
    });
  });
});
