import { NotFoundException } from '@nestjs/common';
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

describe('NotificationsService against PostgreSQL (integration)', () => {
  let prisma: PrismaService;
  let svc: ReturnType<typeof buildServices>;
  let admin: Awaited<ReturnType<typeof seedAdmin>>;
  let r1: Awaited<ReturnType<typeof seedRetailer>>;
  let r2: Awaited<ReturnType<typeof seedRetailer>>;
  let productA: { id: string; name: string };

  beforeAll(async () => {
    prisma = await connectCleanDb();
    svc = buildServices(prisma);
    admin = await seedAdmin(prisma);
    await seedSettings(svc.settings);
    const catalog = await seedCatalog(prisma);
    productA = catalog.productA;
    r1 = await seedRetailer(prisma, { phone: '9822222222', creditLimit: 0 });
    r2 = await seedRetailer(prisma, { phone: '9822222223', creditLimit: 0 });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const place = (retailer: { retailer: { id: string }; user: { id: string } }, qty = 4) =>
    svc.orders.create(retailer.retailer.id, retailer.user.id, {
      items: [{ productId: productA.id, qty }],
      paymentMethod: 'COD',
    } as CreateOrderDto);

  it('creates a notification for every order status change', async () => {
    const order = await place(r1);
    await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);

    const list = await svc.notifications.listForRetailer(r1.retailer.id, {});
    expect(list.total).toBe(1);
    expect(list.unread).toBe(1);
    expect(list.items[0]).toMatchObject({
      type: 'ORDER_STATUS',
      orderId: order.id,
      title: `Order ${order.orderNo} is now approved`,
      body: 'Order approved',
      readAt: null,
    });
  });

  it("keeps each shop's notifications private", async () => {
    expect((await svc.notifications.listForRetailer(r2.retailer.id, {})).items).toEqual([]);
    const mine = (await svc.notifications.listForRetailer(r1.retailer.id, {})).items[0];
    await expect(svc.notifications.markRead(r2.retailer.id, mine.id)).rejects.toThrow(NotFoundException);
  });

  it('marks one notification read and then all of them', async () => {
    const order = await place(r1);
    await svc.orders.changeStatus(order.id, { status: 'ON_HOLD' }, admin.actor);

    let list = await svc.notifications.listForRetailer(r1.retailer.id, {});
    expect(list.total).toBe(2);
    expect(list.unread).toBe(2);

    const read = await svc.notifications.markRead(r1.retailer.id, list.items[0].id);
    expect(read.readAt).not.toBeNull();

    list = await svc.notifications.listForRetailer(r1.retailer.id, {});
    expect(list.unread).toBe(1);

    expect(await svc.notifications.markAllRead(r1.retailer.id)).toEqual({ updated: 1 });
    expect((await svc.notifications.listForRetailer(r1.retailer.id, {})).unread).toBe(0);
    expect(await svc.notifications.markAllRead(r1.retailer.id)).toEqual({ updated: 0 });
  });

  it('uses the cancellation reason as the notification body', async () => {
    const order = await place(r1);
    await svc.orders.changeStatus(order.id, { status: 'APPROVED' }, admin.actor);
    await svc.orders.changeStatus(
      order.id,
      { status: 'CANCELLED', note: 'Duplicate order from the shop' },
      admin.actor,
    );

    const list = await svc.notifications.listForRetailer(r1.retailer.id, { take: '1' });
    expect(list.items[0]).toMatchObject({
      orderId: order.id,
      title: `Order ${order.orderNo} is now cancelled`,
      body: 'Duplicate order from the shop',
    });
    expect(list.total).toBe(4);
  });

  it('paginates newest first', async () => {
    const page1 = await svc.notifications.listForRetailer(r1.retailer.id, { take: '2', skip: '0' });
    const page2 = await svc.notifications.listForRetailer(r1.retailer.id, { take: '2', skip: '2' });
    expect(page1.items).toHaveLength(2);
    expect(page2.items).toHaveLength(2);
    const ids = new Set([...page1.items, ...page2.items].map((n) => n.id));
    expect(ids.size).toBe(4);
  });

  it('lets the office send a message to one shop', async () => {
    const sent = await svc.retailers.sendNotification(r1.retailer.id, {
      title: '  Price update  ',
      body: '  New rates from Monday.  ',
    });
    expect(sent).toMatchObject({ type: 'MESSAGE', title: 'Price update', body: 'New rates from Monday.' });

    const list = await svc.notifications.listForRetailer(r1.retailer.id, { take: '1' });
    expect(list.items[0]).toMatchObject({ type: 'MESSAGE', title: 'Price update', readAt: null });
    expect((await svc.notifications.listForRetailer(r2.retailer.id, {})).items).toEqual([]);

    await expect(
      svc.retailers.sendNotification('00000000-0000-0000-0000-000000000000', { title: 'x', body: 'y' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('notifies a shop when the account is approved and suspended', async () => {
    const pending = await seedRetailer(prisma, { phone: '9822222225', status: 'PENDING' });
    await svc.retailers.approve(pending.retailer.id, { creditLimit: 15000 });
    await svc.retailers.suspend(pending.retailer.id);

    const list = await svc.notifications.listForRetailer(pending.retailer.id, {});
    expect(list.items.map((n) => [n.type, n.title, n.body])).toEqual([
      ['ACCOUNT', 'Account suspended', 'Ordering is paused. Please contact the office.'],
      ['ACCOUNT', 'Account approved', 'Your shop is active with a credit limit of NPR 15000.00.'],
    ]);
  });

  it('notifies a shop when the office records a khata payment', async () => {
    const shop = await seedRetailer(prisma, { phone: '9822222226', outstanding: 500 });
    const res = await svc.khata.recordPayment(
      shop.retailer.id,
      { amount: 200, method: 'CASH' },
      admin.user.id,
    );
    expect(res.outstanding).toBe(300);

    const list = await svc.notifications.listForRetailer(shop.retailer.id, {});
    expect(list.items[0]).toMatchObject({
      type: 'PAYMENT',
      title: 'Payment received',
      body: 'NPR 200.00 received via CASH. Balance NPR 300.00.',
      readAt: null,
    });

    await svc.khata.recordPayment(shop.retailer.id, { amount: 400, method: 'BANK' }, admin.user.id);
    const afterAdvance = await svc.notifications.listForRetailer(shop.retailer.id, { take: '1' });
    expect(afterAdvance.items[0].body).toBe('NPR 400.00 received via BANK. Advance balance NPR 100.00.');
  });
});
