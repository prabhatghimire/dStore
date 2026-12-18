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

/**
 * Regression guard for the money rules frozen in docs/07-decisions-log.md:
 *  - D-15: COD orders debit the khata on DELIVERED and are netted to zero by one
 *          single-shot COD collection entry referencing the order.
 *  - D-16: open credit orders count as pendingCredit; credit sales debit the khata
 *          at DISPATCHED (and only then); available = limit - outstanding - pending.
 *
 * If one of these tests starts failing, a business rule changed — update the
 * decisions log and tell the shop owner before "fixing" the test.
 */
describe('Financial rules regression (D-15 COD ledger + D-16 credit exposure)', () => {
  let prisma: PrismaService;
  let svc: ReturnType<typeof buildServices>;
  let admin: Awaited<ReturnType<typeof seedAdmin>>;
  let retailer: Awaited<ReturnType<typeof seedRetailer>>;
  let productA: { id: string };
  let seq = 0;

  const place = (items: { productId: string; qty: number }[], paymentMethod: 'COD' | 'CREDIT', retailerRef = retailer) =>
    svc.orders.create(retailerRef.retailer.id, retailerRef.user.id, {
      paymentMethod,
      items,
    } as CreateOrderDto);

  beforeAll(async () => {
    prisma = await connectCleanDb();
    svc = buildServices(prisma);
    admin = await seedAdmin(prisma);
    await seedSettings(svc.settings);
    const catalog = await seedCatalog(prisma);
    productA = catalog.productA;
    retailer = await seedRetailer(prisma, {
      phone: '9901000001',
      shopName: 'Regression Store',
      creditLimit: 5000,
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    // Each rule starts from a clean khata so balances are unambiguous.
    await prisma.ledgerEntry.deleteMany({});
    await prisma.payment.deleteMany({});
    await prisma.orderEvent.deleteMany({});
    await prisma.orderItem.deleteMany({});
    await prisma.order.deleteMany({});
    await prisma.retailer.update({ where: { id: retailer.retailer.id }, data: { outstanding: 0 } });
    await prisma.product.update({ where: { id: productA.id }, data: { stockQty: 20 } });
    seq = 0;
  });

  describe('D-15 cash-on-delivery ledger', () => {
    it('posts the COD sale at delivery, nets to zero on collection, and keeps both lines linked to the order', async () => {
      const order = await place([{ productId: productA.id, qty: 2 }], 'COD');
      expect(order.total).toBe(1300); // 2 x 600 + 100 delivery
      expect(order.paymentMethod).toBe('COD');

      // Approve + dispatch never touch the khata for COD.
      await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      await svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor);
      expect(await prisma.ledgerEntry.count()).toBe(0);
      expect(Number((await prisma.retailer.findUniqueOrThrow({ where: { id: retailer.retailer.id } })).outstanding)).toBe(0);

      // Delivery posts the receivable.
      const delivered = await svc.orders.changeStatus(order.id, { status: 'DELIVERED' }, admin.actor);
      expect(delivered.status).toBe('DELIVERED');
      expect(delivered.codCollectedAt).toBeNull();

      const debitEntries = await prisma.ledgerEntry.findMany({ orderBy: { createdAt: 'asc' } });
      expect(debitEntries).toHaveLength(1);
      expect(debitEntries[0]).toMatchObject({
        retailerId: retailer.retailer.id,
        type: 'CREDIT',
        direction: 'DEBIT',
        refType: 'ORDER',
        refId: order.id,
        note: `Cash on delivery sale — order ${order.orderNo}`,
        createdById: admin.user.id,
      });
      expect(Number(debitEntries[0].amount)).toBe(1300);
      expect(Number(debitEntries[0].balanceAfter)).toBe(1300);
      expect(Number((await prisma.retailer.findUniqueOrThrow({ where: { id: retailer.retailer.id } })).outstanding)).toBe(1300);

      // Collecting cash with no method supplied defaults to CASH.
      const collected = await svc.orders.recordCodPayment(order.id, {}, admin.actor);
      expect(collected.status).toBe('DELIVERED');
      expect(collected.codCollectedAt).toBeTruthy();

      const payment = await prisma.payment.findFirstOrThrow();
      expect(payment).toMatchObject({
        retailerId: retailer.retailer.id,
        method: 'CASH',
        createdById: admin.user.id,
      });
      expect(Number(payment.amount)).toBe(1300);

      const entries = await prisma.ledgerEntry.findMany({ orderBy: { createdAt: 'asc' } });
      expect(entries).toHaveLength(2);
      expect(entries[1]).toMatchObject({
        type: 'PAYMENT',
        direction: 'CREDIT',
        refType: 'ORDER',
        refId: order.id,
        note: `COD collected — order ${order.orderNo}`,
      });
      expect(Number(entries[1].amount)).toBe(1300);
      expect(Number(entries[1].balanceAfter)).toBe(0);
      expect(Number((await prisma.retailer.findUniqueOrThrow({ where: { id: retailer.retailer.id } })).outstanding)).toBe(0);

      const events = await prisma.orderEvent.findMany({ where: { orderId: order.id }, orderBy: { createdAt: 'asc' } });
      expect(events.map((e) => [e.fromStatus, e.toStatus])).toEqual([
        [null, 'PLACED'],
        ['PLACED', 'APPROVED'],
        ['APPROVED', 'DISPATCHED'],
        ['DISPATCHED', 'DELIVERED'],
        ['DELIVERED', 'DELIVERED'],
      ]);
      expect(events[4].note).toBe('COD payment recorded (CASH)');
    });

    it('allows the collection only once — repeat attempts are rejected without new money rows', async () => {
      const order = await place([{ productId: productA.id, qty: 2 }], 'COD');
      await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      await svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor);
      await svc.orders.changeStatus(order.id, { status: 'DELIVERED' }, admin.actor);
      await svc.orders.recordCodPayment(order.id, { method: 'CASH' }, admin.actor);

      await expect(svc.orders.recordCodPayment(order.id, { method: 'CASH' }, admin.actor)).rejects.toThrow(
        'The COD payment for this order has already been recorded.',
      );
      expect(await prisma.payment.count()).toBe(1);
      expect(await prisma.ledgerEntry.count()).toBe(2);
      expect(Number((await prisma.retailer.findUniqueOrThrow({ where: { id: retailer.retailer.id } })).outstanding)).toBe(0);
    });

    it('keeps the documented guard messages for wrong method and premature collection', async () => {
      const order = await place([{ productId: productA.id, qty: 2 }], 'COD');
      await expect(svc.orders.recordCodPayment(order.id, {}, admin.actor)).rejects.toThrow(
        'Mark the order as delivered before recording the COD collection.',
      );
      await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      await svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor);
      await svc.orders.changeStatus(order.id, { status: 'DELIVERED' }, admin.actor);

      const credit = await place([{ productId: productA.id, qty: 2 }], 'CREDIT');
      await expect(svc.orders.recordCodPayment(credit.id, {}, admin.actor)).rejects.toThrow(
        'Only cash-on-delivery orders record a delivery payment. Credit orders are billed to the khata on dispatch.',
      );
      // The credit order was rejected purely on method and its khata stays untouched.
      expect(await prisma.ledgerEntry.count()).toBe(1); // only the COD delivery debit
    });

    it('keeps a delivered COD sale on the khata until cash is recorded', async () => {
      const order = await place([{ productId: productA.id, qty: 2 }], 'COD');
      await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      await svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor);
      await svc.orders.changeStatus(order.id, { status: 'DELIVERED' }, admin.actor);

      expect(await svc.khata.getStatement(retailer.retailer.id)).toMatchObject({
        balance: 1300,
        creditLimit: 5000,
        pendingCredit: 0,
        availableCredit: 3700,
      });
    });
  });

  describe('D-16 credit exposure', () => {
    it('holds credit for open credit orders and debits the khata only when dispatched', async () => {
      const order = await place([{ productId: productA.id, qty: 2 }], 'CREDIT'); // 1300
      expect(order.total).toBe(1300);
      expect(order.status).toBe('PLACED');

      // No ledger entry yet; credit is merely held.
      expect(await prisma.ledgerEntry.count()).toBe(0);
      let statement = await svc.khata.getStatement(retailer.retailer.id);
      expect(statement).toMatchObject({ balance: 0, pendingCredit: 1300, availableCredit: 3700 });

      await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      statement = await svc.khata.getStatement(retailer.retailer.id);
      expect(statement).toMatchObject({ balance: 0, pendingCredit: 1300, availableCredit: 3700 });

      const dispatched = await svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor);
      expect(dispatched.status).toBe('DISPATCHED');
      expect(dispatched.paymentMethod).toBe('CREDIT');

      const entries = await prisma.ledgerEntry.findMany();
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({
        type: 'CREDIT',
        direction: 'DEBIT',
        refType: 'ORDER',
        refId: order.id,
        note: `Credit sale — order ${order.orderNo}`,
      });
      expect(Number(entries[0].amount)).toBe(1300);
      expect(Number(entries[0].balanceAfter)).toBe(1300);
      statement = await svc.khata.getStatement(retailer.retailer.id);
      expect(statement).toMatchObject({ balance: 1300, pendingCredit: 0, availableCredit: 3700 });

      // Delivery of a credit order must not debit a second time.
      await svc.orders.changeStatus(order.id, { status: 'DELIVERED' }, admin.actor);
      expect(await prisma.ledgerEntry.count()).toBe(1);
      expect(Number((await prisma.retailer.findUniqueOrThrow({ where: { id: retailer.retailer.id } })).outstanding)).toBe(1300);
    });

    it('counts PLACED, ON_HOLD and APPROVED credit orders toward pendingCredit and frees it on cancel', async () => {
      const placed = await place([{ productId: productA.id, qty: 2 }], 'CREDIT'); // 1300
      const onHold = await place([{ productId: productA.id, qty: 2 }], 'CREDIT'); // 1300
      await svc.orders.changeStatus(onHold.id, { status: 'ON_HOLD', note: 'Confirm timing' }, admin.actor);
      const approved = await place([{ productId: productA.id, qty: 2 }], 'CREDIT'); // 1300 against remaining 2400
      await svc.orders.changeStatus(approved.id, { status: 'APPROVED' }, admin.actor);

      let statement = await svc.khata.getStatement(retailer.retailer.id);
      expect(statement).toMatchObject({ balance: 0, pendingCredit: 3900, availableCredit: 1100 });
      expect(statement.entries).toEqual([]);

      // Further credit is refused with the remaining headroom spelled out.
      await expect(place([{ productId: productA.id, qty: 2 }], 'CREDIT')).rejects.toThrow(
        'Credit limit exceeded. You can order up to NPR 1,100 on credit, but this order is NPR 1,300. Choose Cash on Delivery or pay your khata first.',
      );

      // Cancelling an open credit order releases its hold.
      await svc.orders.changeStatus(placed.id, { status: 'CANCELLED', note: 'No longer needed' }, admin.actor);
      statement = await svc.khata.getStatement(retailer.retailer.id);
      expect(statement).toMatchObject({ balance: 0, pendingCredit: 2600, availableCredit: 2400 });

      // A COD/other order that fits now works, and ON_HOLD -> APPROVED keeps counting.
      const placed2 = await place([{ productId: productA.id, qty: 2 }], 'CREDIT'); // 1300 -> pending 3900
      await svc.orders.changeStatus(onHold.id, { status: 'APPROVED' }, admin.actor);
      statement = await svc.khata.getStatement(retailer.retailer.id);
      expect(statement).toMatchObject({ balance: 0, pendingCredit: 3900, availableCredit: 1100 });
      expect(placed2.status).toBe('PLACED');
    });

    it('reports a fully-used limit and recovers headroom after a khata payment', async () => {
      const first = await place([{ productId: productA.id, qty: 4 }], 'CREDIT'); // 2400 + 100 = 2500
      await svc.orders.changeStatus(first.id, { status: 'APPROVED' }, admin.actor);
      await svc.orders.changeStatus(first.id, { status: 'DISPATCHED' }, admin.actor); // outstanding 2500, available 2500
      const second = await place([{ productId: productA.id, qty: 4 }], 'CREDIT'); // 2500 -> available 0
      await svc.orders.changeStatus(second.id, { status: 'APPROVED' }, admin.actor);
      await svc.orders.changeStatus(second.id, { status: 'DISPATCHED' }, admin.actor); // outstanding 5000, available 0

      await expect(place([{ productId: productA.id, qty: 2 }], 'CREDIT')).rejects.toThrow(
        'Your credit limit (NPR 5,000) is fully used. Choose Cash on Delivery or pay your khata first.',
      );

      // Paying NPR 1,300 restores exactly that much headroom.
      const paid = await svc.khata.recordPayment(retailer.retailer.id, { amount: 1300, method: 'CASH' }, admin.user.id);
      expect(paid.outstanding).toBe(3700);
      const statement = await svc.khata.getStatement(retailer.retailer.id);
      expect(statement).toMatchObject({ balance: 3700, pendingCredit: 0, availableCredit: 1300 });

      const third = await place([{ productId: productA.id, qty: 2 }], 'CREDIT'); // 1300 fits exactly
      expect(third.total).toBe(1300);
      expect((await svc.khata.getStatement(retailer.retailer.id)).availableCredit).toBe(0);

      await expect(place([{ productId: productA.id, qty: 2 }], 'CREDIT')).rejects.toThrow(
        'Your credit limit (NPR 5,000) is fully used. Choose Cash on Delivery or pay your khata first.',
      );
    });

    it('keeps cash-on-delivery orders out of credit exposure entirely', async () => {
      const cod = await place([{ productId: productA.id, qty: 2 }], 'COD');
      const statement = await svc.khata.getStatement(retailer.retailer.id);
      expect(statement).toMatchObject({ balance: 0, pendingCredit: 0, availableCredit: 5000 });
      expect(cod.paymentMethod).toBe('COD');
    });

    it('never debits the khata or releases stock until the order actually changes status', async () => {
      const before = Number((await prisma.product.findUniqueOrThrow({ where: { id: productA.id } })).stockQty);
      const order = await place([{ productId: productA.id, qty: 2 }], 'CREDIT');
      expect(Number((await prisma.product.findUniqueOrThrow({ where: { id: productA.id } })).stockQty)).toBe(before);
      await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
      expect(Number((await prisma.product.findUniqueOrThrow({ where: { id: productA.id } })).stockQty)).toBe(before);
      await svc.orders.changeStatus(order.id, { status: 'DISPATCHED' }, admin.actor);
      expect(Number((await prisma.product.findUniqueOrThrow({ where: { id: productA.id } })).stockQty)).toBe(before - 2);
      await svc.orders.changeStatus(order.id, { status: 'DELIVERED' }, admin.actor);
      expect(Number((await prisma.product.findUniqueOrThrow({ where: { id: productA.id } })).stockQty)).toBe(before - 2);
      await svc.khata.getStatement(retailer.retailer.id);
      expect(await prisma.ledgerEntry.count()).toBe(1);
      expect(Number((await prisma.retailer.findUniqueOrThrow({ where: { id: retailer.retailer.id } })).outstanding)).toBe(1300);
      void seq;
    });
  });
});
