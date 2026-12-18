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

describe('DashboardService against PostgreSQL (integration)', () => {
  let prisma: PrismaService;
  let svc: ReturnType<typeof buildServices>;

  beforeAll(async () => {
    prisma = await connectCleanDb();
    svc = buildServices(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('returns zeroed KPIs and empty lists on an empty database', async () => {
    const res = await svc.dashboard.get();
    expect(res.kpis).toEqual({
      ordersToday: 0,
      pendingOrders: 0,
      activeRetailers: 0,
      pendingApprovals: 0,
      lowStockCount: 0,
      totalOutstanding: 0,
      monthSales: 0,
      deliveredThisMonth: 0,
    });
    expect(res.recentOrders).toEqual([]);
    expect(res.actionOrders).toEqual([]);
    expect(res.lowStockProducts).toEqual([]);
    expect(res.topProductsMonth).toEqual([]);
  });

  it('aggregates retailer, order, stock and sales metrics from live rows', async () => {
    const admin = await seedAdmin(prisma);
    await seedSettings(svc.settings);
    const { category, productA, productB, productM } = await seedCatalog(prisma);
    const rApproved = await seedRetailer(prisma, { phone: '9891000001', status: 'APPROVED', creditLimit: 20000 });
    const rSecond = await seedRetailer(prisma, { phone: '9891000002', status: 'APPROVED', creditLimit: 20000 });
    await seedRetailer(prisma, { phone: '9891000003', status: 'PENDING' });
    await seedRetailer(prisma, { phone: '9891000004', status: 'SUSPENDED' });

    // productB starts at 5 with threshold 3; a second low-stock product sits at threshold exactly
    const lowProduct = await prisma.product.create({
      data: {
        sku: 'DASH-LOW',
        name: 'Dash Low',
        categoryId: category.id,
        unit: 'pc',
        price: 50,
        stockQty: 3,
        lowStockThreshold: 3,
      },
    });
    // inactive low product must not be counted
    await prisma.product.create({
      data: {
        sku: 'DASH-OFF',
        name: 'Inactive Low',
        categoryId: category.id,
        unit: 'pc',
        price: 50,
        stockQty: 0,
        lowStockThreshold: 3,
        isActive: false,
      },
    });

    const place = (retailer: { retailer: { id: string }; user: { id: string } }, dto: Partial<CreateOrderDto> & { items: { productId: string; qty: number }[] }) =>
      svc.orders.create(retailer.retailer.id, retailer.user.id, {
        paymentMethod: 'COD',
        ...dto,
      } as CreateOrderDto);

    // 1. Delivered COD order today: 3 x A = 1800 + 100 delivery = 1900.
    const delivered = await place(rApproved, { items: [{ productId: productA.id, qty: 3 }] });
    await svc.orders.changeStatus(delivered.id, { status: 'APPROVED' }, admin.actor);
    await svc.orders.changeStatus(delivered.id, { status: 'DISPATCHED' }, admin.actor);
    await svc.orders.changeStatus(delivered.id, { status: 'DELIVERED' }, admin.actor);
    await svc.orders.recordCodPayment(delivered.id, { method: 'CASH' }, admin.actor);

    // 2. Dispatched CREDIT order for the second retailer: 2 x A = 1200 + 100 = 1300.
    const dispatched = await place(rSecond, { items: [{ productId: productA.id, qty: 2 }], paymentMethod: 'CREDIT' });
    await svc.orders.changeStatus(dispatched.id, { status: 'APPROVED' }, admin.actor);
    await svc.orders.changeStatus(dispatched.id, { status: 'DISPATCHED' }, admin.actor);

    // 3. Open orders: one PLACED (COD, 1 x M x 3? below min) -> use 3 x M = 600 below minimum, so 2 x M? no.
    //    Combine 1 x B (100) + 3 x M (600) + 2 x A? Keep simple: 2 x A = 1200 + 100 = 1300 COD.
    const placed = await place(rApproved, { items: [{ productId: productA.id, qty: 2 }] });
    // 4. ON_HOLD order: 1 x A + 1 x M = 800 below minimum; use 2 x A = 1200 + 100 = 1300.
    const onHold = await place(rSecond, { items: [{ productId: productA.id, qty: 2 }] });
    await svc.orders.changeStatus(onHold.id, { status: 'ON_HOLD', note: 'Checking address' }, admin.actor);
    // 5. Cancelled order must be excluded from counts/sales, though it counts as an order today and in recent list.
    const cancelled = await place(rSecond, { items: [{ productId: productA.id, qty: 2 }] });
    await svc.orders.changeStatus(cancelled.id, { status: 'CANCELLED', note: 'Duplicate' }, admin.actor);

    // Force stock levels: A becomes low (2), lowProduct already low, B still at 5 (not low).
    await prisma.product.update({ where: { id: productA.id }, data: { stockQty: 2 } });
    await prisma.product.update({ where: { id: productB.id }, data: { stockQty: 5 } });

    const res = await svc.dashboard.get();

    // orders today: 5 placed; pending: placed + on_hold = 2
    expect(res.kpis.ordersToday).toBe(5);
    expect(res.kpis.pendingOrders).toBe(2);
    expect(res.kpis.activeRetailers).toBe(2);
    expect(res.kpis.pendingApprovals).toBe(1);
    // low stock: productA (2 <= 3), productB? no (5 > 3), lowProduct (3 <= 3), productM? 10 > 3 no => 2
    expect(res.kpis.lowStockCount).toBe(2);
    // outstanding: delivered COD order 1900 was paid -> 0; dispatched credit 1300; r2 outstanding = 1300
    expect(res.kpis.totalOutstanding).toBe(1300);
    // month sales: DISPATCHED/DELIVERED orders only = 1900 + 1300 = 3200 (placed/on-hold/cancelled excluded)
    expect(res.kpis.monthSales).toBe(3200);
    expect(res.kpis.deliveredThisMonth).toBe(1);

    expect(res.recentOrders).toHaveLength(5);
    expect(res.recentOrders.map((o: any) => o.id)).toContain(placed.id);
    expect(res.recentOrders.map((o: any) => o.id)).toContain(cancelled.id);
    expect(res.recentOrders.map((o: any) => o.orderNo)).toEqual(
      expect.arrayContaining([delivered.orderNo, dispatched.orderNo, placed.orderNo, onHold.orderNo, cancelled.orderNo]),
    );
    expect(res.recentOrders[0]).toHaveProperty('retailer');
    expect(res.recentOrders[0].retailer).toMatchObject({ shopName: expect.any(String), phone: expect.any(String) });

    expect(res.actionOrders.map((o: any) => o.id)).toEqual([placed.id, onHold.id]);

    expect(res.lowStockProducts.map((p: any) => p.id).sort()).toEqual([productA.id, lowProduct.id].sort());
    expect(res.lowStockProducts.every((p: any) => p.stockQty <= p.lowStockThreshold)).toBe(true);
    expect(res.lowStockProducts.find((p: any) => p.id === productA.id)).toMatchObject({ stockQty: 2 });

    // Top products this month across DISPATCHED + DELIVERED orders:
    // A: delivered 3 + dispatched 2 = 5 bags, 5 * 600 = 3000
    expect(res.topProductsMonth).toEqual([
      { productId: productA.id, name: 'Int Rice', unit: 'bag', qty: 5, sales: 3000 },
    ]);
  });

  it('caps recent orders at 8, action list at 10 and low stock products at 10', async () => {
    // previous test left 5 orders + 2 low products; add 6 more open orders and 10 more low products
    const admin = await prisma.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
    const { category, productM } = {
      category: await prisma.category.findFirstOrThrow(),
      productM: await prisma.product.findUniqueOrThrow({ where: { sku: 'INT-M' } }),
    };
    const retailers = await prisma.retailer.findMany({ where: { status: 'APPROVED' }, orderBy: { createdAt: 'asc' } });
    const r = retailers[0];
    const user = await prisma.user.findUniqueOrThrow({ where: { id: r.userId } });

    for (let i = 0; i < 10; i += 1) {
      await svc.orders.create(r.id, user.id, {
        paymentMethod: 'COD',
        items: [{ productId: productM.id, qty: 3 }, { productId: (await prisma.product.findUniqueOrThrow({ where: { sku: 'INT-A' } })).id, qty: 1 }],
      } as CreateOrderDto);
    }
    for (let i = 0; i < 10; i += 1) {
      await prisma.product.create({
        data: {
          sku: `DASH-LOW-${i}`,
          name: `Low Product ${i}`,
          categoryId: category.id,
          unit: 'pc',
          price: 10,
          stockQty: 0,
          lowStockThreshold: 5,
        },
      });
    }
    expect(admin.id).toBeTruthy();

    const res = await svc.dashboard.get();
    expect(res.recentOrders).toHaveLength(8);
    expect(res.actionOrders).toHaveLength(10);
    expect(res.lowStockProducts).toHaveLength(10);
    expect(res.kpis.lowStockCount).toBe(12); // productA + lowProduct + 10 new
    expect(res.kpis.pendingOrders).toBe(12); // 2 open from before + 10 new
    // ordering: lowStockProducts ascending by stockQty (ties by name)
    const stocks = res.lowStockProducts.map((p: any) => p.stockQty);
    expect([...stocks].sort((a, b) => a - b)).toEqual(stocks);
    // actionOrders oldest first
    const created = res.actionOrders.map((o: any) => new Date(o.createdAt).getTime());
    expect([...created].sort((a, b) => a - b)).toEqual(created);
  });
});
