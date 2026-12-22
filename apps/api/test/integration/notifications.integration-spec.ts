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
});
