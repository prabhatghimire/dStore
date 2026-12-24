import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const YEAR = new Date().getFullYear();
const PREFIX = '/api/v1';

describe('dStore API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken = '';

  let categoryId = '';
  let productA: any; // price 600, stock 20
  let productB: any; // price 100, stock 5
  let productM: any; // price 200, moq 3, stock 10

  let r1: { token: string; retailerId: string; userId: string; phone: string };
  let r2: { token: string; retailerId: string; userId: string; phone: string };

  const api = () => request(app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function createApprovedRetailer(
    phone: string,
    shopName: string,
    creditLimit = 0,
  ): Promise<{ token: string; retailerId: string; userId: string; phone: string }> {
    await api()
      .post(`${PREFIX}/auth/register`)
      .send({ phone, name: `Owner ${phone.slice(-4)}`, shopName, area: 'Test Area' })
      .expect(201);

    const list = await api()
      .get(`${PREFIX}/admin/retailers`)
      .query({ search: phone })
      .set(bearer(adminToken))
      .expect(200);
    const found = list.body.items.find((x: any) => x.phone === phone);
    expect(found).toBeDefined();
    expect(found.status).toBe('PENDING');

    await api()
      .post(`${PREFIX}/admin/retailers/${found.id}/approve`)
      .set(bearer(adminToken))
      .send({ creditLimit })
      .expect(201)
      .expect((res) => {
        expect(res.body.status).toBe('APPROVED');
      });

    const otp = await api().post(`${PREFIX}/auth/otp/request`).send({ phone }).expect(200);
    expect(otp.body.devCode).toBe('123456');

    const verified = await api()
      .post(`${PREFIX}/auth/otp/verify`)
      .send({ phone, code: '123456' })
      .expect(200);
    expect(verified.body.token).toBeTruthy();
    return {
      token: verified.body.token,
      retailerId: found.id,
      userId: verified.body.retailer.userId,
      phone,
    };
  }

  function placeOrder(
    token: string,
    items: { productId: string; qty: number }[],
    paymentMethod: 'COD' | 'CREDIT' = 'COD',
    extra: Record<string, unknown> = {},
  ) {
    return api()
      .post(`${PREFIX}/orders`)
      .set(bearer(token))
      .send({ items, paymentMethod, ...extra });
  }

  function setStatus(orderId: string, status: string, note?: string) {
    return api()
      .patch(`${PREFIX}/admin/orders/${orderId}/status`)
      .set(bearer(adminToken))
      .send(note === undefined ? { status } : { status, note });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
    prisma = app.get(PrismaService);

    await prisma.$executeRawUnsafe(
      `TRUNCATE TABLE "OrderItem","OrderEvent","Order","LedgerEntry","Payment","StockMovement","Product","Category","DeviceToken","OtpCode","Retailer","User","Setting","Counter" RESTART IDENTITY CASCADE`,
    );

    const hash = await bcrypt.hash('Admin@12345', 4);
    await prisma.user.create({
      data: { name: 'Test Admin', email: 'admin@test.local', passwordHash: hash, role: 'ADMIN' },
    });

    const login = await api()
      .post(`${PREFIX}/auth/admin/login`)
      .send({ email: 'admin@test.local', password: 'Admin@12345' })
      .expect(200);
    adminToken = login.body.token;

    await api()
      .patch(`${PREFIX}/settings`)
      .set(bearer(adminToken))
      .send({ deliveryCharge: 100, freeDeliveryAbove: 5000, minOrderValue: 1000, storeNotice: 'Test notice' })
      .expect(200);

    const cat = await api()
      .post(`${PREFIX}/categories`)
      .set(bearer(adminToken))
      .send({ name: 'Test Staples', sortOrder: 1 })
      .expect(201);
    categoryId = cat.body.id;

    productA = (
      await api()
        .post(`${PREFIX}/products`)
        .set(bearer(adminToken))
        .send({
          sku: 'TEST-A',
          name: 'Test Rice',
          categoryId,
          unit: 'bag',
          price: 600,
          moq: 1,
          stockQty: 20,
          lowStockThreshold: 3,
          isFeatured: true,
        })
        .expect(201)
    ).body;

    productB = (
      await api()
        .post(`${PREFIX}/products`)
        .set(bearer(adminToken))
        .send({
          sku: 'TEST-B',
          name: 'Test Oil',
          categoryId,
          unit: 'jar',
          price: 100,
          moq: 1,
          stockQty: 5,
          lowStockThreshold: 2,
        })
        .expect(201)
    ).body;

    productM = (
      await api()
        .post(`${PREFIX}/products`)
        .set(bearer(adminToken))
        .send({
          sku: 'TEST-M',
          name: 'Test MOQ Item',
          categoryId,
          unit: 'pack',
          price: 200,
          moq: 3,
          stockQty: 10,
          lowStockThreshold: 2,
        })
        .expect(201)
    ).body;
  });

  afterAll(async () => {
    if (prisma) await prisma.$disconnect();
    if (app) await app.close();
  });

  // ------------------------------------------------------------------ health

  it('GET /health is public and reports the database up', async () => {
    const res = await api().get(`${PREFIX}/health`).expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('up');
    expect(res.body.time).toBeTruthy();
  });

  describe('request id', () => {
    it('echoes a safe caller X-Request-Id on health and API responses', async () => {
      const health = await api().get(`${PREFIX}/health`).set('X-Request-Id', 'health-probe-1').expect(200);
      expect(health.headers['x-request-id']).toBe('health-probe-1');

      const products = await api()
        .get(`${PREFIX}/products`)
        .set(bearer(adminToken))
        .set('X-Request-Id', 'e2e-trace-42')
        .expect(200);
      expect(products.headers['x-request-id']).toBe('e2e-trace-42');
    });

    it('replaces a missing or unsafe X-Request-Id with a generated UUID', async () => {
      const missing = await api().get(`${PREFIX}/products`).set(bearer(adminToken)).expect(200);
      expect(missing.headers['x-request-id']).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );

      const unsafe = await api()
        .get(`${PREFIX}/products`)
        .set(bearer(adminToken))
        .set('X-Request-Id', 'bad id with spaces')
        .expect(200);
      expect(unsafe.headers['x-request-id']).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
    });
  });

  // -------------------------------------------------------------------- auth

  describe('auth', () => {
    it('rejects a bad admin password and accepts the right one', async () => {
      await api()
        .post(`${PREFIX}/auth/admin/login`)
        .send({ email: 'admin@test.local', password: 'wrong' })
        .expect(401);

      const res = await api()
        .post(`${PREFIX}/auth/admin/login`)
        .send({ email: 'ADMIN@test.local', password: 'Admin@12345' })
        .expect(200);
      expect(res.body.token).toBeTruthy();
      expect(res.body.user.role).toBe('ADMIN');
      expect(res.body.user.passwordHash).toBeUndefined();

      const me = await api().get(`${PREFIX}/auth/me`).set(bearer(res.body.token)).expect(200);
      expect(me.body.user.email).toBe('admin@test.local');
    });

    it('requires a bearer token on protected routes', async () => {
      await api().get(`${PREFIX}/admin/dashboard`).expect(401);
      await api().get(`${PREFIX}/admin/dashboard`).set(bearer('not-a-token')).expect(401);
    });

    it('rejects unknown, pending, and suspended retailers at OTP request', async () => {
      await api().post(`${PREFIX}/auth/otp/request`).send({ phone: '9899999999' }).expect(404);

      await api()
        .post(`${PREFIX}/auth/register`)
        .send({ phone: '9800000010', name: 'Ram Test', shopName: 'Ram Test Store' })
        .expect(201);

      await api()
        .post(`${PREFIX}/auth/register`)
        .send({ phone: '9800000010', name: 'Duplicate Owner', shopName: 'Duplicate Shop' })
        .expect(409);

      const pendingOtp = await api().post(`${PREFIX}/auth/otp/request`).send({ phone: '9800000010' }).expect(403);
      expect(pendingOtp.body.message).toMatch(/waiting for approval/i);

      // Approve via admin, but with a wrong OTP first, then the right code.
      const list = await api()
        .get(`${PREFIX}/admin/retailers`)
        .query({ status: 'PENDING', search: '9800000010' })
        .set(bearer(adminToken))
        .expect(200);
      expect(list.body.total).toBe(1);
      const retailerId = list.body.items[0].id;

      await api()
        .post(`${PREFIX}/admin/retailers/${retailerId}/approve`)
        .set(bearer(adminToken))
        .send({ creditLimit: 5000 })
        .expect(201);

      const req = await api().post(`${PREFIX}/auth/otp/request`).send({ phone: '9800000010' }).expect(200);
      expect(req.body.sent).toBe(true);
      expect(req.body.devCode).toBe('123456');

      const wrong = await api()
        .post(`${PREFIX}/auth/otp/verify`)
        .send({ phone: '9800000010', code: '000000' })
        .expect(400);
      expect(wrong.body.message).toMatch(/4 attempts left/);

      const ok = await api()
        .post(`${PREFIX}/auth/otp/verify`)
        .send({ phone: '9800000010', code: '123456' })
        .expect(200);
      expect(ok.body.token).toBeTruthy();
      expect(ok.body.retailer.shopName).toBe('Ram Test Store');
      expect(ok.body.retailer.status).toBe('APPROVED');
      r1 = { token: ok.body.token, retailerId, userId: ok.body.retailer.userId, phone: '9800000010' };

      // OTP cannot be replayed once consumed.
      await api()
        .post(`${PREFIX}/auth/otp/verify`)
        .send({ phone: '9800000010', code: '123456' })
        .expect(400);

      // Suspended retailers cannot request an OTP.
      const susp = await createApprovedRetailer('9800000030', 'Suspended Store', 0);
      await api()
        .post(`${PREFIX}/admin/retailers/${susp.retailerId}/suspend`)
        .set(bearer(adminToken))
        .expect(201);
      const blocked = await api().post(`${PREFIX}/auth/otp/request`).send({ phone: '9800000030' }).expect(403);
      expect(blocked.body.message).toMatch(/suspended/i);

      // Admin created retailer (approved immediately) and duplicate phone.
      const created = await api()
        .post(`${PREFIX}/admin/retailers`)
        .set(bearer(adminToken))
        .send({
          phone: '9800000050',
          name: 'Admin Made',
          shopName: 'Admin Made Store',
          area: 'Pokhara',
          creditLimit: 2000,
        })
        .expect(201);
      expect(created.body.status).toBe('APPROVED');
      expect(created.body.availableCredit).toBe(2000);
      await api()
        .post(`${PREFIX}/admin/retailers`)
        .set(bearer(adminToken))
        .send({ phone: '9800000050', name: 'Admin Made', shopName: 'Another' })
        .expect(409);
    });

    it('saves a device token and returns /auth/me for the retailer', async () => {
      await api()
        .post(`${PREFIX}/auth/device-token`)
        .set(bearer(r1.token))
        .send({ token: 'ExponentPushToken[test-device-1]', platform: 'ANDROID' })
        .expect(200)
        .expect((res) => expect(res.body.ok).toBe(true));

      const me = await api().get(`${PREFIX}/auth/me`).set(bearer(r1.token)).expect(200);
      expect(me.body.user.phone).toBe(r1.phone);
      expect(me.body.retailer.id).toBe(r1.retailerId);
    });
  });

  // -------------------------------------------------------------- catalog/RBAC

  describe('catalog and roles', () => {
    it('keeps retailers out of admin-only routes', async () => {
      await api().post(`${PREFIX}/categories`).set(bearer(r1.token)).send({ name: 'Nope' }).expect(403);
      await api().post(`${PREFIX}/products`).set(bearer(r1.token)).send({}).expect(403);
      await api().get(`${PREFIX}/admin/dashboard`).set(bearer(r1.token)).expect(403);
      await api().get(`${PREFIX}/admin/orders`).set(bearer(r1.token)).expect(403);
      await api().get(`${PREFIX}/admin/retailers`).set(bearer(r1.token)).expect(403);
      await api().get(`${PREFIX}/admin/retailers/${r1.retailerId}/ledger`).set(bearer(r1.token)).expect(403);
      await api()
        .post(`${PREFIX}/admin/retailers/${r1.retailerId}/payments`)
        .set(bearer(r1.token))
        .send({ amount: 100, method: 'CASH' })
        .expect(403);
      await api().patch(`${PREFIX}/settings`).set(bearer(r1.token)).send({ minOrderValue: 10 }).expect(403);
      await api().get(`${PREFIX}/admin/retailers`).set(bearer(adminToken)).expect(200);
    });

    it('lets retailers read the active catalog but hides inactive products', async () => {
      const cats = await api().get(`${PREFIX}/categories`).set(bearer(r1.token)).expect(200);
      expect(cats.body.items.length).toBe(1);

      const featured = await api().get(`${PREFIX}/products`).query({ featured: 'true' }).set(bearer(r1.token)).expect(200);
      expect(featured.body.items.map((p: any) => p.id)).toContain(productA.id);

      const search = await api()
        .get(`${PREFIX}/products`)
        .query({ search: 'oil' })
        .set(bearer(r1.token))
        .expect(200);
      expect(search.body.items.map((p: any) => p.id)).toEqual([productB.id]);
      expect(search.body.items[0].category).toMatchObject({ name: 'Test Staples' });
    });

    it('validates product creation and stock adjustments', async () => {
      const dup = await api()
        .post(`${PREFIX}/products`)
        .set(bearer(adminToken))
        .send({ sku: 'test-a', name: 'Duplicate SKU', categoryId, unit: 'bag', price: 10 })
        .expect(409);
      expect(dup.body.message).toMatch(/already used/i);

      // Opening stock wrote a PURCHASE_IN movement.
      const movements = await api()
        .get(`${PREFIX}/products/${productM.id}/movements`)
        .set(bearer(adminToken))
        .expect(200);
      expect(movements.body.items[0].type).toBe('PURCHASE_IN');
      expect(movements.body.items[0].qtyChange).toBe(10);

      const down = await api()
        .post(`${PREFIX}/products/${productM.id}/stock`)
        .set(bearer(adminToken))
        .send({ qtyChange: -3, note: 'Damaged' })
        .expect(201);
      expect(down.body.product.stockQty).toBe(7);
      expect(down.body.movement.type).toBe('ADJUSTMENT');

      const tooMany = await api()
        .post(`${PREFIX}/products/${productM.id}/stock`)
        .set(bearer(adminToken))
        .send({ qtyChange: -100 })
        .expect(400);
      expect(tooMany.body.message).toMatch(/Cannot remove 100/);

      await api()
        .post(`${PREFIX}/products/${productM.id}/stock`)
        .set(bearer(adminToken))
        .send({ qtyChange: 0 })
        .expect(400);

      // Category with active products cannot be deactivated.
      await api().delete(`${PREFIX}/categories/${categoryId}`).set(bearer(adminToken)).expect(400);

      // Inactive product becomes invisible to retailers.
      const tmp = await api()
        .post(`${PREFIX}/products`)
        .set(bearer(adminToken))
        .send({ sku: 'TEST-TMP', name: 'Temporary', categoryId, unit: 'pc', price: 50, stockQty: 3 })
        .expect(201);
      await api().delete(`${PREFIX}/products/${tmp.body.id}`).set(bearer(adminToken)).expect(200);
      await api().get(`${PREFIX}/products/${tmp.body.id}`).set(bearer(r1.token)).expect(404);
      await api().get(`${PREFIX}/products/${tmp.body.id}`).set(bearer(adminToken)).expect(200);
    });
  });

  // ------------------------------------------------------------ order validation

  describe('order validation', () => {
    it('rejects empty carts, unknown fields and invalid ids', async () => {
      await api().post(`${PREFIX}/orders`).set(bearer(r1.token)).send({ items: [], paymentMethod: 'COD' }).expect(400);
      await api()
        .post(`${PREFIX}/orders`)
        .set(bearer(r1.token))
        .send({ items: [{ productId: productA.id, qty: 2 }], paymentMethod: 'COD', surprise: true })
        .expect(400);
      await api()
        .post(`${PREFIX}/orders`)
        .set(bearer(r1.token))
        .send({ items: [{ productId: 'not-a-uuid', qty: 2 }], paymentMethod: 'COD' })
        .expect(400);
    });

    it('enforces minimum order value, MOQ and stock at placement', async () => {
      const belowMin = await placeOrder(r1.token, [{ productId: productA.id, qty: 1 }]);
      expect(belowMin.status).toBe(400);
      expect(belowMin.body.message).toMatch(/Minimum order value is NPR 1,000/);

      const belowMoq = await placeOrder(r1.token, [
        { productId: productA.id, qty: 1 },
        { productId: productM.id, qty: 2 },
      ]);
      expect(belowMoq.status).toBe(400);
      expect(belowMoq.body.message).toMatch(/minimum order quantity is 3/);

      const tooMany = await placeOrder(r1.token, [{ productId: productB.id, qty: 6 }]);
      expect(tooMany.status).toBe(400);
      expect(tooMany.body.message).toMatch(/only 5 jar available/);
    });

    it('does not let admin tokens shop as retailers', async () => {
      await api()
        .post(`${PREFIX}/orders`)
        .set(bearer(adminToken))
        .send({ items: [{ productId: productA.id, qty: 2 }], paymentMethod: 'COD' })
        .expect(403);
      await api().get(`${PREFIX}/me/orders`).set(bearer(adminToken)).expect(403);
    });
  });

  // ------------------------------------------------------------------ COD flow

  describe('COD order lifecycle', () => {
    let orderId = '';
    let orderNo = '';

    it('places an order with snapshots and delivery charge (stock untouched)', async () => {
      const res = await placeOrder(r1.token, [{ productId: productA.id, qty: 2 }], 'COD', {
        notes: 'Call before delivery',
        deliveryDate: '2026-12-25',
      });
      expect(res.status).toBe(201);
      const o = res.body;
      orderId = o.id;
      orderNo = o.orderNo;
      expect(o.orderNo).toBe(`DS-${YEAR}-000001`);
      expect(o.status).toBe('PLACED');
      expect(o.paymentMethod).toBe('COD');
      expect(o.subtotal).toBe(1200);
      expect(o.deliveryCharge).toBe(100);
      expect(o.total).toBe(1300);
      expect(o.notes).toBe('Call before delivery');
      expect(o.deliveryDate).toBe('2026-12-25');
      expect(o.items).toHaveLength(1);
      expect(o.items[0]).toMatchObject({ productName: 'Test Rice', unit: 'bag', qty: 2, unitPrice: 600, lineTotal: 1200 });
      expect(o.events).toHaveLength(1);
      expect(o.events[0]).toMatchObject({ fromStatus: null, toStatus: 'PLACED', actorRole: 'RETAILER' });

      // Stock and khata are untouched at placement.
      const product = await api().get(`${PREFIX}/products/${productA.id}`).set(bearer(adminToken)).expect(200);
      expect(product.body.stockQty).toBe(20);
      const ledger = await api().get(`${PREFIX}/admin/retailers/${r1.retailerId}/ledger`).set(bearer(adminToken)).expect(200);
      expect(ledger.body.balance).toBe(0);
      expect(ledger.body.total).toBe(0);
    });

    it('shows the order to its owner and admin, but hides it from other retailers', async () => {
      const mine = await api().get(`${PREFIX}/me/orders/${orderId}`).set(bearer(r1.token)).expect(200);
      expect(mine.body.orderNo).toBe(orderNo);
      expect(mine.body.retailer.shopName).toBe('Ram Test Store');

      const myList = await api().get(`${PREFIX}/me/orders`).set(bearer(r1.token)).expect(200);
      expect(myList.body.total).toBe(1);
      expect(myList.body.counts.PLACED).toBe(1);
      expect(myList.body.counts.ALL).toBe(1);

      const searched = await api()
        .get(`${PREFIX}/me/orders`)
        .query({ search: orderNo.toLowerCase() })
        .set(bearer(r1.token))
        .expect(200);
      expect(searched.body.items.map((o: { id: string }) => o.id)).toEqual([orderId]);
      expect(searched.body.counts.ALL).toBe(1);

      const noMatch = await api()
        .get(`${PREFIX}/me/orders`)
        .query({ search: 'DS-NO-SUCH-ORDER' })
        .set(bearer(r1.token))
        .expect(200);
      expect(noMatch.body.items).toHaveLength(0);

      const notifications = await api().get(`${PREFIX}/me/notifications`).set(bearer(r1.token)).expect(200);
      expect(Array.isArray(notifications.body.items)).toBe(true);
      expect(typeof notifications.body.unread).toBe('number');
      await api().get(`${PREFIX}/me/notifications`).set(bearer(adminToken)).expect(403);

      await api()
        .post(`${PREFIX}/admin/retailers/${r1.retailerId}/notifications`)
        .set(bearer(adminToken))
        .send({ title: 'Office note', body: 'Stock arrives tomorrow.' })
        .expect(201);
      await api()
        .post(`${PREFIX}/admin/retailers/${r1.retailerId}/notifications`)
        .set(bearer(r1.token))
        .send({ title: 'Nope', body: 'Not allowed.' })
        .expect(403);
      const afterSend = await api().get(`${PREFIX}/me/notifications`).set(bearer(r1.token)).expect(200);
      expect(afterSend.body.items[0]).toMatchObject({
        type: 'MESSAGE',
        title: 'Office note',
        body: 'Stock arrives tomorrow.',
        readAt: null,
      });
      expect(afterSend.body.unread).toBeGreaterThan(notifications.body.unread);

      const adminDetail = await api().get(`${PREFIX}/admin/orders/${orderId}`).set(bearer(adminToken)).expect(200);
      expect(adminDetail.body.retailer.phone).toBe(r1.phone);

      r2 = await createApprovedRetailer('9800000020', 'Ganesh Test Store', 3000);
      await api().get(`${PREFIX}/me/orders/${orderId}`).set(bearer(r2.token)).expect(404);
      const otherList = await api().get(`${PREFIX}/me/orders`).set(bearer(r2.token)).expect(200);
      expect(otherList.body.total).toBe(0);
      const otherFilter = await api()
        .get(`${PREFIX}/me/orders`)
        .query({ status: 'PLACED' })
        .set(bearer(r2.token))
        .expect(200);
      expect(otherFilter.body.items).toHaveLength(0);
    });

    it('enforces the status flow', async () => {
      const skip = await setStatus(orderId, 'DELIVERED');
      expect(skip.status).toBe(400);
      expect(skip.body.message).toMatch(/cannot be moved to delivered/i);

      const approve = await setStatus(orderId, 'APPROVED', 'Verified on phone');
      expect(approve.status).toBe(200);
      expect(approve.body.status).toBe('APPROVED');
      expect(approve.body.events[1]).toMatchObject({
        fromStatus: 'PLACED',
        toStatus: 'APPROVED',
        note: 'Verified on phone',
        actorRole: 'ADMIN',
      });

      const again = await setStatus(orderId, 'APPROVED');
      expect(again.status).toBe(400);
      expect(again.body.message).toMatch(/already approved/i);
    });

    it('deducts stock and writes a movement on dispatch, but no khata debit for COD', async () => {
      const res = await setStatus(orderId, 'DISPATCHED');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('DISPATCHED');
      expect(res.body.dispatchedAt).toBeTruthy();

      const product = await api().get(`${PREFIX}/products/${productA.id}`).set(bearer(adminToken)).expect(200);
      expect(product.body.stockQty).toBe(18);

      const movements = await api()
        .get(`${PREFIX}/products/${productA.id}/movements`)
        .set(bearer(adminToken))
        .expect(200);
      const out = movements.body.items.find((m: any) => m.type === 'ORDER_OUT');
      expect(out).toMatchObject({ qtyChange: -2, refType: 'ORDER', refId: orderId });

      const ledger = await api().get(`${PREFIX}/admin/retailers/${r1.retailerId}/ledger`).set(bearer(adminToken)).expect(200);
      expect(ledger.body.balance).toBe(0);
    });

    it('blocks cancellation after dispatch and early COD collection', async () => {
      const cancel = await setStatus(orderId, 'CANCELLED', 'Too late');
      expect(cancel.status).toBe(400);

      const early = await api()
        .post(`${PREFIX}/admin/orders/${orderId}/record-delivery-payment`)
        .set(bearer(adminToken))
        .send({})
        .expect(400);
      expect(early.body.message).toMatch(/Mark the order as delivered/);
    });

    it('posts a COD sale debit at delivery and offsets it when payment is recorded', async () => {
      const delivered = await setStatus(orderId, 'DELIVERED');
      expect(delivered.status).toBe(200);
      expect(delivered.body.deliveredAt).toBeTruthy();

      let ledger = await api().get(`${PREFIX}/admin/retailers/${r1.retailerId}/ledger`).set(bearer(adminToken)).expect(200);
      expect(ledger.body.balance).toBe(1300);
      expect(ledger.body.availableCredit).toBe(3700);
      expect(ledger.body.entries[0]).toMatchObject({
        type: 'CREDIT',
        direction: 'DEBIT',
        amount: 1300,
        balanceAfter: 1300,
        refType: 'ORDER',
        refId: orderId,
      });

      const collect = await api()
        .post(`${PREFIX}/admin/orders/${orderId}/record-delivery-payment`)
        .set(bearer(adminToken))
        .send({ method: 'CASH', note: 'Cash handed to rider' })
        .expect(201);
      expect(collect.body.codCollectedAt).toBeTruthy();
      expect(collect.body.events).toHaveLength(5);
      expect(collect.body.events[4].note).toMatch(/COD payment recorded \(CASH\)/);

      ledger = await api().get(`${PREFIX}/admin/retailers/${r1.retailerId}/ledger`).set(bearer(adminToken)).expect(200);
      expect(ledger.body.balance).toBe(0);
      expect(ledger.body.total).toBe(2);
      expect(ledger.body.entries[0]).toMatchObject({
        type: 'PAYMENT',
        direction: 'CREDIT',
        amount: 1300,
        balanceAfter: 0,
        refType: 'ORDER',
        refId: orderId,
      });

      const payments = await api().get(`${PREFIX}/admin/retailers/${r1.retailerId}/payments`).set(bearer(adminToken)).expect(200);
      expect(payments.body.total).toBe(1);
      expect(payments.body.items[0]).toMatchObject({ amount: 1300, method: 'CASH' });

      const detail = await api().get(`${PREFIX}/admin/retailers/${r1.retailerId}`).set(bearer(adminToken)).expect(200);
      expect(detail.body.outstanding).toBe(0);
      expect(detail.body.stats.totalOrders).toBe(1);
      expect(detail.body.stats.deliveredOrders).toBe(1);
      expect(detail.body.stats.totalSales).toBe(1300);

      const second = await api()
        .post(`${PREFIX}/admin/orders/${orderId}/record-delivery-payment`)
        .set(bearer(adminToken))
        .send({})
        .expect(400);
      expect(second.body.message).toMatch(/already been recorded/);

      // Delivered is terminal.
      await setStatus(orderId, 'CANCELLED', 'No').expect(400);
    });
  });

  // ------------------------------------------- freight, cancel, hold, shortage

  describe('delivery charge, cancellation, hold and stock shortage', () => {
    it('gives free delivery above the threshold and requires a cancel reason', async () => {
      const res = await placeOrder(r1.token, [{ productId: productA.id, qty: 10 }], 'COD');
      expect(res.status).toBe(201);
      expect(res.body.orderNo).toBe(`DS-${YEAR}-000002`);
      expect(res.body.subtotal).toBe(6000);
      expect(res.body.deliveryCharge).toBe(0);
      expect(res.body.total).toBe(6000);

      const noReason = await setStatus(res.body.id, 'CANCELLED');
      expect(noReason.status).toBe(400);
      expect(noReason.body.message).toMatch(/reason/i);

      const cancelled = await setStatus(res.body.id, 'CANCELLED', 'Ordered by mistake');
      expect(cancelled.status).toBe(200);
      expect(cancelled.body.status).toBe('CANCELLED');
      expect(cancelled.body.cancelReason).toBe('Ordered by mistake');

      await setStatus(res.body.id, 'APPROVED').expect(400);

      // Stock was never touched by the cancelled order.
      const product = await api().get(`${PREFIX}/products/${productA.id}`).set(bearer(adminToken)).expect(200);
      expect(product.body.stockQty).toBe(18);
    });

    it('allows ON_HOLD -> APPROVED and cancel before dispatch', async () => {
      const res = await placeOrder(r1.token, [
        { productId: productA.id, qty: 2 },
        { productId: productB.id, qty: 3 },
      ]);
      expect(res.status).toBe(201);
      expect(res.body.total).toBe(1600); // 1200 + 300 + 100 delivery

      const hold = await setStatus(res.body.id, 'ON_HOLD', 'Confirming stock');
      expect(hold.status).toBe(200);
      expect(hold.body.status).toBe('ON_HOLD');

      const holdAgain = await setStatus(res.body.id, 'ON_HOLD');
      expect(holdAgain.status).toBe(400);
      expect(holdAgain.body.message).toMatch(/already on hold/i);

      // ON_HOLD cannot jump straight to DISPATCHED.
      const skip = await setStatus(res.body.id, 'DISPATCHED');
      expect(skip.status).toBe(400);

      const approve = await setStatus(res.body.id, 'APPROVED');
      expect(approve.status).toBe(200);

      const cancel = await setStatus(res.body.id, 'CANCELLED', 'Customer closed shop');
      expect(cancel.status).toBe(200);
      expect(cancel.body.status).toBe('CANCELLED');
      expect(cancel.body.cancelReason).toBe('Customer closed shop');
    });

    it('rejects dispatch when stock is short, without partial updates', async () => {
      const res = await placeOrder(r1.token, [
        { productId: productA.id, qty: 2 },
        { productId: productB.id, qty: 5 },
      ]);
      expect(res.status).toBe(201);
      expect(res.body.total).toBe(1800);
      const id = res.body.id;
      await setStatus(id, 'APPROVED').expect(200);

      // Someone sells 3 of the 5 jars before this order ships.
      await api()
        .post(`${PREFIX}/products/${productB.id}/stock`)
        .set(bearer(adminToken))
        .send({ qtyChange: -3, note: 'Walk-in sale' })
        .expect(201);

      const fail = await setStatus(id, 'DISPATCHED');
      expect(fail.status).toBe(400);
      expect(fail.body.message).toMatch(/Not enough stock for Test Oil/);

      // Nothing changed: still approved, stock untouched for product A too.
      const detail = await api().get(`${PREFIX}/admin/orders/${id}`).set(bearer(adminToken)).expect(200);
      expect(detail.body.status).toBe('APPROVED');
      expect(detail.body.dispatchedAt).toBeNull();
      const a = await api().get(`${PREFIX}/products/${productA.id}`).set(bearer(adminToken)).expect(200);
      expect(a.body.stockQty).toBe(18);
      const b = await api().get(`${PREFIX}/products/${productB.id}`).set(bearer(adminToken)).expect(200);
      expect(b.body.stockQty).toBe(2);

      // Restock and dispatch again.
      await api()
        .post(`${PREFIX}/products/${productB.id}/stock`)
        .set(bearer(adminToken))
        .send({ qtyChange: 10, note: 'Supplier delivery' })
        .expect(201);
      const ok = await setStatus(id, 'DISPATCHED');
      expect(ok.status).toBe(200);
      expect(ok.body.status).toBe('DISPATCHED');

      const aAfter = await api().get(`${PREFIX}/products/${productA.id}`).set(bearer(adminToken)).expect(200);
      expect(aAfter.body.stockQty).toBe(16);
      const bAfter = await api().get(`${PREFIX}/products/${productB.id}`).set(bearer(adminToken)).expect(200);
      expect(bAfter.body.stockQty).toBe(7);

      // Delivered: COD debit posted.
      await setStatus(id, 'DELIVERED').expect(200);
      const ledger = await api().get(`${PREFIX}/admin/retailers/${r1.retailerId}/ledger`).set(bearer(adminToken)).expect(200);
      expect(ledger.body.balance).toBe(1800);

      // Cancel after delivery rejected.
      const late = await setStatus(id, 'CANCELLED', 'Nope');
      expect(late.status).toBe(400);
    });
  });

  // ------------------------------------------------------------- credit / khata

  describe('credit orders and khata', () => {
    it('checks available credit at placement, debits at dispatch and settles by payment', async () => {
      const first = await placeOrder(r2.token, [{ productId: productA.id, qty: 4 }], 'CREDIT');
      expect(first.status).toBe(201);
      expect(first.body.total).toBe(2500); // 2400 + 100
      expect(first.body.paymentMethod).toBe('CREDIT');

      const overLimit = await placeOrder(r2.token, [{ productId: productA.id, qty: 2 }], 'CREDIT');
      expect(overLimit.status).toBe(400);
      expect(overLimit.body.message).toMatch(/Credit limit exceeded\. .*NPR 500.*NPR 1,300/);

      // COD is still allowed with no credit left.
      const cod = await placeOrder(r2.token, [{ productId: productA.id, qty: 2 }], 'COD');
      expect(cod.status).toBe(201);
      await setStatus(cod.body.id, 'CANCELLED', 'Test cleanup').expect(200);

      await setStatus(first.body.id, 'APPROVED').expect(200);
      const dispatched = await setStatus(first.body.id, 'DISPATCHED');
      expect(dispatched.status).toBe(200);

      let ledger = await api().get(`${PREFIX}/admin/retailers/${r2.retailerId}/ledger`).set(bearer(adminToken)).expect(200);
      expect(ledger.body.balance).toBe(2500);
      expect(ledger.body.availableCredit).toBe(500);
      expect(ledger.body.entries[0]).toMatchObject({
        type: 'CREDIT',
        direction: 'DEBIT',
        amount: 2500,
        refType: 'ORDER',
        refId: first.body.id,
      });
      const stock = await api().get(`${PREFIX}/products/${productA.id}`).set(bearer(adminToken)).expect(200);
      expect(stock.body.stockQty).toBe(12);

      // Credit order cannot use the COD collection endpoint.
      await setStatus(first.body.id, 'DELIVERED').expect(200);
      const badCollect = await api()
        .post(`${PREFIX}/admin/orders/${first.body.id}/record-delivery-payment`)
        .set(bearer(adminToken))
        .send({})
        .expect(400);
      expect(badCollect.body.message).toMatch(/Only cash-on-delivery/);

      // Partial khata payment.
      const pay = await api()
        .post(`${PREFIX}/admin/retailers/${r2.retailerId}/payments`)
        .set(bearer(adminToken))
        .send({ amount: 1000, method: 'ESEWA', reference: 'ESW-1001', note: 'Part payment' })
        .expect(201);
      expect(pay.body.outstanding).toBe(1500);
      expect(pay.body.entry).toMatchObject({ type: 'PAYMENT', direction: 'CREDIT', amount: 1000, balanceAfter: 1500 });
      expect(pay.body.payment.method).toBe('ESEWA');

      ledger = await api().get(`${PREFIX}/admin/retailers/${r2.retailerId}/ledger`).set(bearer(adminToken)).expect(200);
      expect(ledger.body.balance).toBe(1500);
      expect(ledger.body.availableCredit).toBe(1500);

      // Now the credit order fits.
      const second = await placeOrder(r2.token, [{ productId: productA.id, qty: 2 }], 'CREDIT');
      expect(second.status).toBe(201);
      expect(second.body.total).toBe(1300);

      // Overpayment leaves an advance (negative balance) and raises available credit.
      const advance = await api()
        .post(`${PREFIX}/admin/retailers/${r2.retailerId}/payments`)
        .set(bearer(adminToken))
        .send({ amount: 5000, method: 'BANK', reference: 'NIC-ASIA-1' })
        .expect(201);
      expect(advance.body.outstanding).toBe(-3500);

      const khata = await api().get(`${PREFIX}/me/khata`).set(bearer(r2.token)).expect(200);
      expect(khata.body.balance).toBe(-3500);
      expect(khata.body.creditLimit).toBe(3000);
      // The second credit order (1,300) is still open and holds credit until dispatch.
      expect(khata.body.pendingCredit).toBe(1300);
      expect(khata.body.availableCredit).toBe(5200);
      expect(khata.body.total).toBe(3); // debit 2500, payment 1000, payment 5000
      expect(khata.body.entries[0]).toMatchObject({ type: 'PAYMENT', balanceAfter: -3500 });

      const paged = await api().get(`${PREFIX}/me/khata`).query({ take: 2, skip: 1 }).set(bearer(r2.token)).expect(200);
      expect(paged.body.entries).toHaveLength(2);
      expect(paged.body.total).toBe(3);

      // Dispatching the second order adds the debit on top of the advance.
      await setStatus(second.body.id, 'APPROVED').expect(200);
      await setStatus(second.body.id, 'DISPATCHED').expect(200);
      const finalLedger = await api().get(`${PREFIX}/admin/retailers/${r2.retailerId}/ledger`).set(bearer(adminToken)).expect(200);
      expect(finalLedger.body.balance).toBe(-2200);
      expect(finalLedger.body.pendingCredit).toBe(0);
      expect(finalLedger.body.availableCredit).toBe(5200);
    });

    it('validates payment input and missing retailers', async () => {
      await api()
        .post(`${PREFIX}/admin/retailers/${r2.retailerId}/payments`)
        .set(bearer(adminToken))
        .send({ amount: 0, method: 'CASH' })
        .expect(400);
      await api()
        .post(`${PREFIX}/admin/retailers/${r2.retailerId}/payments`)
        .set(bearer(adminToken))
        .send({ amount: 100, method: 'BITCOIN' })
        .expect(400);
      await api()
        .post(`${PREFIX}/admin/retailers/00000000-0000-4000-8000-000000000000/payments`)
        .set(bearer(adminToken))
        .send({ amount: 100, method: 'CASH' })
        .expect(404);
      await api()
        .get(`${PREFIX}/admin/retailers/00000000-0000-4000-8000-000000000000/ledger`)
        .set(bearer(adminToken))
        .expect(404);
    });
  });

  // --------------------------------------- profile, retail admin, dashboard

  describe('profile, retailer management, settings and dashboard', () => {
    it('lets a retailer read and update only editable profile fields', async () => {
      const me = await api().get(`${PREFIX}/me/profile`).set(bearer(r1.token)).expect(200);
      expect(me.body.shopName).toBe('Ram Test Store');
      expect(me.body.creditLimit).toBe(5000);

      const updated = await api()
        .patch(`${PREFIX}/me/profile`)
        .set(bearer(r1.token))
        .send({ shopName: 'Ram Kirana Pasal', area: 'Old Baneshwor' })
        .expect(200);
      expect(updated.body.shopName).toBe('Ram Kirana Pasal');
      expect(updated.body.area).toBe('Old Baneshwor');
      expect(updated.body.phone).toBe(r1.phone);

      await api()
        .patch(`${PREFIX}/me/profile`)
        .set(bearer(r1.token))
        .send({ creditLimit: 999999 })
        .expect(400);
    });

    it('lists, searches and updates retailers from admin', async () => {
      const all = await api().get(`${PREFIX}/admin/retailers`).set(bearer(adminToken)).expect(200);
      expect(all.body.total).toBeGreaterThanOrEqual(4);
      expect(all.body.counts.APPROVED).toBe(3); // r1, r2, admin-created minus suspended -> r1, r2, admin-created = 3
      expect(all.body.counts.SUSPENDED).toBe(1);

      const filtered = await api()
        .get(`${PREFIX}/admin/retailers`)
        .query({ status: 'APPROVED', search: 'Ganesh' })
        .set(bearer(adminToken))
        .expect(200);
      expect(filtered.body.items).toHaveLength(1);
      expect(filtered.body.items[0].id).toBe(r2.retailerId);

      const patched = await api()
        .patch(`${PREFIX}/admin/retailers/${r2.retailerId}`)
        .set(bearer(adminToken))
        .send({ area: 'Koteshwor', creditLimit: 4000, panVat: '302222222' })
        .expect(200);
      expect(patched.body.area).toBe('Koteshwor');
      expect(patched.body.creditLimit).toBe(4000);
      expect(patched.body.panVat).toBe('302222222');

      // Suspending a non-approved retailer fails; approving an approved one fails.
      const susp = await api()
        .get(`${PREFIX}/admin/retailers`)
        .query({ status: 'SUSPENDED' })
        .set(bearer(adminToken))
        .expect(200);
      await api()
        .post(`${PREFIX}/admin/retailers/${susp.body.items[0].id}/suspend`)
        .set(bearer(adminToken))
        .expect(400);
      await api()
        .post(`${PREFIX}/admin/retailers/${r2.retailerId}/approve`)
        .set(bearer(adminToken))
        .send({})
        .expect(400);

      // Admin list filters and searches orders.
      const byStatus = await api()
        .get(`${PREFIX}/admin/orders`)
        .query({ status: 'DELIVERED', search: 'Ganesh' })
        .set(bearer(adminToken))
        .expect(200);
      expect(byStatus.body.items).toHaveLength(1);
      expect(byStatus.body.items[0].retailer.shopName).toBe('Ganesh Test Store');
      expect(byStatus.body.counts.ALL).toBeGreaterThanOrEqual(1);
    });

    it('updates settings for admin and serves them to retailers', async () => {
      const updated = await api()
        .patch(`${PREFIX}/settings`)
        .set(bearer(adminToken))
        .send({ deliveryCharge: 150, freeDeliveryAbove: 6000, minOrderValue: 1200 })
        .expect(200);
      expect(updated.body).toMatchObject({
        deliveryCharge: 150,
        freeDeliveryAbove: 6000,
        minOrderValue: 1200,
        storeNotice: 'Test notice',
      });

      const read = await api().get(`${PREFIX}/settings`).set(bearer(r1.token)).expect(200);
      expect(read.body.deliveryCharge).toBe(150);

      // New settings are used when placing an order: 1200 subtotal = min value, charge 150.
      const order = await placeOrder(r1.token, [{ productId: productA.id, qty: 2 }], 'COD');
      expect(order.status).toBe(201);
      expect(order.body.subtotal).toBe(1200);
      expect(order.body.deliveryCharge).toBe(150);
      expect(order.body.total).toBe(1350);
      await setStatus(order.body.id, 'CANCELLED', 'Cleanup').expect(200);

      await api()
        .patch(`${PREFIX}/settings`)
        .set(bearer(adminToken))
        .send({ deliveryCharge: 100, freeDeliveryAbove: 5000, minOrderValue: 1000 })
        .expect(200);
    });

    it('returns dashboard KPIs and lists', async () => {
      // Leave productM at 1 (threshold 2) so it shows up as low stock.
      await api()
        .post(`${PREFIX}/products/${productM.id}/stock`)
        .set(bearer(adminToken))
        .send({ qtyChange: -6, note: 'Low stock test' })
        .expect(201);

      const res = await api().get(`${PREFIX}/admin/dashboard`).set(bearer(adminToken)).expect(200);
      const k = res.body.kpis;
      expect(k.ordersToday).toBeGreaterThanOrEqual(5);
      expect(k.pendingOrders).toBe(0); // every open order has been actioned
      expect(res.body.actionOrders).toHaveLength(0);
      expect(k.activeRetailers).toBe(3);
      expect(k.pendingApprovals).toBe(0);
      expect(k.lowStockCount).toBe(1);
      expect(typeof k.totalOutstanding).toBe('number');
      expect(typeof k.monthSales).toBe('number');
      expect(k.monthSales).toBeGreaterThanOrEqual(1300 + 1800 + 2500);
      expect(k.deliveredThisMonth).toBeGreaterThanOrEqual(3);

      expect(Array.isArray(res.body.recentOrders)).toBe(true);
      expect(res.body.recentOrders.length).toBeGreaterThan(0);
      expect(res.body.recentOrders[0].retailer.shopName).toBeTruthy();
      expect(Array.isArray(res.body.lowStockProducts)).toBe(true);
      expect(res.body.lowStockProducts.map((p: any) => p.id)).toContain(productM.id);
      expect(Array.isArray(res.body.topProductsMonth)).toBe(true);
      expect(res.body.topProductsMonth.length).toBeGreaterThan(0);
      const riceTop = res.body.topProductsMonth.find((t: any) => t.productId === productA.id);
      expect(riceTop).toBeDefined();
      expect(riceTop.sales).toBeGreaterThan(0);
    });
  });
});
