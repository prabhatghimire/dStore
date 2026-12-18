/**
 * Development seed for dStore.
 *
 * Resets all business tables and creates a realistic demo dataset:
 *  - admin@dstore.local / Admin@12345
 *  - 5 categories, 16 FMCG products (one deliberately low on stock)
 *  - 4 retailers: 2 approved (one with a khata balance), 1 pending, 1 suspended
 *  - settings: delivery charge, free-delivery threshold, minimum order value
 *  - 2 orders: a PLACED COD order and a DELIVERED credit order with ledger + payment
 *
 * Run: pnpm db:seed
 */
import { PrismaClient, Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const YEAR = new Date().getFullYear();

const categories: { name: string; slug: string; sortOrder: number }[] = [
  { name: 'Grocery & Staples', slug: 'grocery-staples', sortOrder: 1 },
  { name: 'Beverages', slug: 'beverages', sortOrder: 2 },
  { name: 'Snacks', slug: 'snacks', sortOrder: 3 },
  { name: 'Personal Care', slug: 'personal-care', sortOrder: 4 },
  { name: 'Household', slug: 'household', sortOrder: 5 },
];

type SeedProduct = {
  sku: string;
  name: string;
  categorySlug: string;
  brand?: string;
  description?: string;
  unit: string;
  price: number;
  mrp?: number;
  moq: number;
  stockQty: number;
  lowStockThreshold: number;
  isFeatured?: boolean;
};

const products: SeedProduct[] = [
  // Grocery & Staples
  {
    sku: 'RICE-SM-25',
    name: 'Sona Mansuli Rice 25kg',
    categorySlug: 'grocery-staples',
    brand: 'Local Mill',
    description: 'Aged Sona Mansuli rice, 25kg bag. Everyday staple for retail shops.',
    unit: 'bag',
    price: 2450,
    mrp: 2600,
    moq: 1,
    stockQty: 40,
    lowStockThreshold: 8,
    isFeatured: true,
  },
  {
    sku: 'OIL-SUN-5L',
    name: 'Fortune Sunflower Oil 5L',
    categorySlug: 'grocery-staples',
    brand: 'Fortune',
    description: 'Refined sunflower oil, 5 litre jar.',
    unit: 'jar',
    price: 1550,
    mrp: 1650,
    moq: 1,
    stockQty: 30,
    lowStockThreshold: 6,
    isFeatured: true,
  },
  {
    sku: 'SUGAR-1KG',
    name: 'Sugar 1kg',
    categorySlug: 'grocery-staples',
    brand: 'Shree Ram',
    unit: 'kg',
    price: 110,
    mrp: 125,
    moq: 10,
    stockQty: 200,
    lowStockThreshold: 30,
  },
  {
    sku: 'ATTA-10KG',
    name: 'Wheat Flour (Atta) 10kg',
    categorySlug: 'grocery-staples',
    brand: 'Chakki Fresh',
    unit: 'bag',
    price: 620,
    mrp: 680,
    moq: 1,
    stockQty: 25,
    lowStockThreshold: 5,
  },
  {
    sku: 'DAL-MAS-1KG',
    name: 'Masoor Dal 1kg',
    categorySlug: 'grocery-staples',
    brand: 'Nepali Farm',
    unit: 'kg',
    price: 165,
    mrp: 180,
    moq: 5,
    stockQty: 80,
    lowStockThreshold: 15,
  },
  // Beverages
  {
    sku: 'TEA-TOK-1KG',
    name: 'Tokla Tea 1kg',
    categorySlug: 'beverages',
    brand: 'Tokla',
    description: 'Strong CTC tea leaves, 1kg pouch.',
    unit: 'pack',
    price: 640,
    mrp: 700,
    moq: 1,
    stockQty: 22,
    lowStockThreshold: 5,
    isFeatured: true,
  },
  {
    sku: 'COKE-1.5L',
    name: 'Coca-Cola 1.5L',
    categorySlug: 'beverages',
    brand: 'Coca-Cola',
    unit: 'bottle',
    price: 120,
    mrp: 130,
    moq: 6,
    stockQty: 60,
    lowStockThreshold: 12,
  },
  {
    sku: 'JUICE-REAL-1L',
    name: 'Real Mixed Fruit Juice 1L',
    categorySlug: 'beverages',
    brand: 'Real',
    unit: 'pack',
    price: 180,
    mrp: 200,
    moq: 6,
    stockQty: 40,
    lowStockThreshold: 10,
  },
  // Snacks
  {
    sku: 'WAIWAI-30',
    name: 'Wai Wai Noodles (carton of 30)',
    categorySlug: 'snacks',
    brand: 'Wai Wai',
    description: 'Full carton of 30 packets (75g each). Fast mover.',
    unit: 'carton',
    price: 750,
    mrp: 900,
    moq: 1,
    stockQty: 35,
    lowStockThreshold: 8,
    isFeatured: true,
  },
  {
    sku: 'BISC-GLUC-12',
    name: 'Glucose Biscuits (pack of 12)',
    categorySlug: 'snacks',
    brand: 'Nebico',
    unit: 'pack',
    price: 480,
    mrp: 540,
    moq: 1,
    stockQty: 28,
    lowStockThreshold: 6,
  },
  {
    sku: 'CHIPS-KUR-24',
    name: 'Kurkure Chips (carton of 24)',
    categorySlug: 'snacks',
    brand: 'Kurkure',
    unit: 'carton',
    price: 960,
    mrp: 1080,
    moq: 1,
    stockQty: 18,
    lowStockThreshold: 5,
  },
  // Personal Care
  {
    sku: 'SOAP-LB-12',
    name: 'Lifebuoy Soap 100g (pack of 12)',
    categorySlug: 'personal-care',
    brand: 'Lifebuoy',
    unit: 'pack',
    price: 540,
    mrp: 600,
    moq: 1,
    stockQty: 24,
    lowStockThreshold: 6,
  },
  {
    sku: 'COLG-100G',
    name: 'Colgate Toothpaste 100g',
    categorySlug: 'personal-care',
    brand: 'Colgate',
    unit: 'tube',
    price: 110,
    mrp: 125,
    moq: 6,
    stockQty: 70,
    lowStockThreshold: 12,
  },
  {
    sku: 'SHAMP-DOVE-180',
    name: 'Dove Shampoo 180ml',
    categorySlug: 'personal-care',
    brand: 'Dove',
    unit: 'bottle',
    price: 320,
    mrp: 360,
    moq: 3,
    stockQty: 15,
    lowStockThreshold: 4,
  },
  // Household
  {
    sku: 'DET-SURF-1KG',
    name: 'Surf Excel Detergent 1kg',
    categorySlug: 'household',
    brand: 'Surf Excel',
    description: 'Low stock in demo data so the dashboard low-stock list is populated.',
    unit: 'pack',
    price: 290,
    mrp: 320,
    moq: 3,
    stockQty: 6,
    lowStockThreshold: 8,
  },
  {
    sku: 'PHENYL-LIZ-1L',
    name: 'Lizol Phenyl 1L',
    categorySlug: 'household',
    brand: 'Lizol',
    unit: 'bottle',
    price: 235,
    mrp: 260,
    moq: 3,
    stockQty: 26,
    lowStockThreshold: 6,
  },
];

async function main() {
  console.log('Resetting tables...');
  // Order matters because of foreign keys.
  await prisma.$transaction([
    prisma.orderEvent.deleteMany(),
    prisma.orderItem.deleteMany(),
    prisma.order.deleteMany(),
    prisma.ledgerEntry.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.stockMovement.deleteMany(),
    prisma.product.deleteMany(),
    prisma.category.deleteMany(),
    prisma.deviceToken.deleteMany(),
    prisma.otpCode.deleteMany(),
    prisma.retailer.deleteMany(),
    prisma.user.deleteMany(),
    prisma.setting.deleteMany(),
    prisma.counter.deleteMany(),
  ]);

  // ---- settings -------------------------------------------------------------
  await prisma.setting.createMany({
    data: [
      { key: 'delivery_charge', value: '100' },
      { key: 'free_delivery_above', value: '5000' },
      { key: 'min_order_value', value: '1000' },
      { key: 'store_notice', value: 'Orders placed before 2 PM are delivered the next day within Kathmandu Valley.' },
    ],
  });

  // ---- staff ----------------------------------------------------------------
  const adminHash = await bcrypt.hash('Admin@12345', 10);
  const managerHash = await bcrypt.hash('Manager@12345', 10);
  const admin = await prisma.user.create({
    data: { name: 'Store Admin', email: 'admin@dstore.local', passwordHash: adminHash, role: 'ADMIN' },
  });
  await prisma.user.create({
    data: { name: 'Store Manager', email: 'manager@dstore.local', passwordHash: managerHash, role: 'MANAGER' },
  });

  // ---- categories -----------------------------------------------------------
  const categoryBySlug = new Map<string, string>();
  for (const c of categories) {
    const created = await prisma.category.create({ data: c });
    categoryBySlug.set(c.slug, created.id);
  }

  // ---- products -------------------------------------------------------------
  const productBySku = new Map<string, { id: string; name: string; unit: string; price: Prisma.Decimal }>();
  for (const p of products) {
    const categoryId = categoryBySlug.get(p.categorySlug);
    if (!categoryId) throw new Error(`Unknown category ${p.categorySlug}`);
    const created = await prisma.product.create({
      data: {
        sku: p.sku,
        name: p.name,
        categoryId,
        brand: p.brand ?? null,
        description: p.description ?? null,
        unit: p.unit,
        price: p.price,
        mrp: p.mrp ?? null,
        moq: p.moq,
        stockQty: p.stockQty,
        lowStockThreshold: p.lowStockThreshold,
        isFeatured: p.isFeatured ?? false,
        movements: {
          create: {
            type: 'PURCHASE_IN',
            qtyChange: p.stockQty,
            note: 'Opening stock (seed)',
            createdById: admin.id,
          },
        },
      },
    });
    productBySku.set(p.sku, {
      id: created.id,
      name: created.name,
      unit: created.unit,
      price: created.price,
    });
  }

  // ---- retailers ------------------------------------------------------------
  const sharma = await prisma.retailer.create({
    data: {
      user: { create: { name: 'Ram Sharma', phone: '9800000001', role: 'RETAILER' } },
      shopName: 'Sharma Kirana Store',
      ownerName: 'Ram Sharma',
      address: 'New Baneshwor, Kathmandu',
      area: 'Baneshwor',
      panVat: '301234567',
      status: 'APPROVED',
      creditLimit: 50000,
    },
    include: { user: true },
  });

  const ganesh = await prisma.retailer.create({
    data: {
      user: { create: { name: 'Ganesh Thapa', phone: '9800000002', role: 'RETAILER' } },
      shopName: 'Ganesh General Store',
      ownerName: 'Ganesh Thapa',
      address: 'Koteshwor Chowk, Kathmandu',
      area: 'Koteshwor',
      panVat: '301234568',
      status: 'APPROVED',
      creditLimit: 30000,
    },
    include: { user: true },
  });

  await prisma.retailer.create({
    data: {
      user: { create: { name: 'Sita Gurung', phone: '9800000009', role: 'RETAILER' } },
      shopName: 'Sita Pasal',
      ownerName: 'Sita Gurung',
      address: 'Lalitpur-10',
      area: 'Lagankhel',
      status: 'PENDING',
      creditLimit: 0,
    },
  });

  await prisma.retailer.create({
    data: {
      user: { create: { name: 'Bikash Rai', phone: '9800000008', role: 'RETAILER' } },
      shopName: 'Rai Store',
      ownerName: 'Bikash Rai',
      address: 'Bhaktapur',
      area: 'Suryabinayak',
      status: 'SUSPENDED',
      creditLimit: 10000,
    },
  });

  // ---- demo order 1: PLACED COD (Sharma) ------------------------------------
  const rice = productBySku.get('RICE-SM-25')!;
  const waiwai = productBySku.get('WAIWAI-30')!;
  const now = new Date();
  const order1Subtotal = 2450 + 750 * 2; // 3950
  const order1Delivery = 100;
  const order1Total = order1Subtotal + order1Delivery; // 4050

  await prisma.order.create({
    data: {
      orderNo: `DS-${YEAR}-000001`,
      retailerId: sharma.id,
      status: 'PLACED',
      paymentMethod: 'COD',
      subtotal: order1Subtotal,
      deliveryCharge: order1Delivery,
      total: order1Total,
      notes: 'Please deliver before 10 AM if possible.',
      items: {
        create: [
          {
            productId: rice.id,
            productName: rice.name,
            unit: rice.unit,
            qty: 1,
            unitPrice: 2450,
            lineTotal: 2450,
          },
          {
            productId: waiwai.id,
            productName: waiwai.name,
            unit: waiwai.unit,
            qty: 2,
            unitPrice: 750,
            lineTotal: 1500,
          },
        ],
      },
      events: {
        create: {
          toStatus: 'PLACED',
          note: 'Order placed',
          actorId: sharma.userId,
          actorRole: 'RETAILER',
          createdAt: new Date(now.getTime() - 45 * 60 * 1000),
        },
      },
      createdAt: new Date(now.getTime() - 45 * 60 * 1000),
    },
  });

  // ---- demo order 2: DELIVERED CREDIT (Ganesh) with khata --------------------
  const tea = productBySku.get('TEA-TOK-1KG')!;
  const soap = productBySku.get('SOAP-LB-12')!;
  const sugar = productBySku.get('SUGAR-1KG')!;

  const lines = [
    { p: tea, qty: 2, unitPrice: 640 }, // 1280
    { p: soap, qty: 2, unitPrice: 540 }, // 1080
    { p: sugar, qty: 10, unitPrice: 110 }, // 1100
  ];
  const order2Subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0); // 3460
  const order2Delivery = 100;
  const order2Total = order2Subtotal + order2Delivery; // 3560
  const placedAt = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
  const approvedAt = new Date(placedAt.getTime() + 30 * 60 * 1000);
  const dispatchedAt = new Date(placedAt.getTime() + 3 * 60 * 60 * 1000);
  const deliveredAt = new Date(placedAt.getTime() + 26 * 60 * 60 * 1000);

  const order2 = await prisma.$transaction(async (tx) => {
    const order = await tx.order.create({
      data: {
        orderNo: `DS-${YEAR}-000002`,
        retailerId: ganesh.id,
        status: 'DELIVERED',
        paymentMethod: 'CREDIT',
        subtotal: order2Subtotal,
        deliveryCharge: order2Delivery,
        total: order2Total,
        dispatchedAt,
        deliveredAt,
        createdAt: placedAt,
        items: {
          create: lines.map((l) => ({
            productId: l.p.id,
            productName: l.p.name,
            unit: l.p.unit,
            qty: l.qty,
            unitPrice: l.unitPrice,
            lineTotal: l.unitPrice * l.qty,
          })),
        },
        events: {
          create: [
            {
              toStatus: 'PLACED',
              note: 'Order placed',
              actorId: ganesh.userId,
              actorRole: 'RETAILER',
              createdAt: placedAt,
            },
            {
              fromStatus: 'PLACED',
              toStatus: 'APPROVED',
              note: 'Order approved',
              actorId: admin.id,
              actorRole: 'ADMIN',
              createdAt: approvedAt,
            },
            {
              fromStatus: 'APPROVED',
              toStatus: 'DISPATCHED',
              note: 'Order dispatched',
              actorId: admin.id,
              actorRole: 'ADMIN',
              createdAt: dispatchedAt,
            },
            {
              fromStatus: 'DISPATCHED',
              toStatus: 'DELIVERED',
              note: 'Order delivered',
              actorId: admin.id,
              actorRole: 'ADMIN',
              createdAt: deliveredAt,
            },
          ],
        },
      },
    });

    // Stock was deducted at dispatch.
    for (const l of lines) {
      await tx.product.update({ where: { id: l.p.id }, data: { stockQty: { decrement: l.qty } } });
      await tx.stockMovement.create({
        data: {
          productId: l.p.id,
          type: 'ORDER_OUT',
          qtyChange: -l.qty,
          refType: 'ORDER',
          refId: order.id,
          note: `Order ${order.orderNo}`,
          createdById: admin.id,
          createdAt: dispatchedAt,
        },
      });
    }

    // Credit sale debit at dispatch.
    await tx.ledgerEntry.create({
      data: {
        retailerId: ganesh.id,
        type: 'CREDIT',
        direction: 'DEBIT',
        amount: order2Total,
        balanceAfter: order2Total,
        refType: 'ORDER',
        refId: order.id,
        note: `Credit sale — order ${order.orderNo}`,
        createdById: admin.id,
        createdAt: dispatchedAt,
      },
    });
    await tx.retailer.update({ where: { id: ganesh.id }, data: { outstanding: order2Total } });

    // Partial payment against the khata two days after delivery.
    const paidAt = new Date(deliveredAt.getTime() + 2 * 24 * 60 * 60 * 1000);
    const paymentAmount = 1500;
    const balanceAfter = order2Total - paymentAmount; // 2060
    const payment = await tx.payment.create({
      data: {
        retailerId: ganesh.id,
        amount: paymentAmount,
        method: 'ESEWA',
        reference: 'ESW-88213',
        note: 'Part payment against khata',
        receivedAt: paidAt,
        createdById: admin.id,
        createdAt: paidAt,
      },
    });
    await tx.ledgerEntry.create({
      data: {
        retailerId: ganesh.id,
        type: 'PAYMENT',
        direction: 'CREDIT',
        amount: paymentAmount,
        balanceAfter,
        refType: 'PAYMENT',
        refId: payment.id,
        note: 'Part payment against khata',
        createdById: admin.id,
        createdAt: paidAt,
      },
    });
    await tx.retailer.update({ where: { id: ganesh.id }, data: { outstanding: balanceAfter } });

    return order;
  });

  // Counter must continue after the seeded order numbers.
  await prisma.counter.create({ data: { key: `order-${YEAR}`, value: 2 } });

  console.log('Seed complete.');
  console.table({
    admin: 'admin@dstore.local / Admin@12345',
    manager: 'manager@dstore.local / Manager@12345',
    retailerApproved: '9800000001 (Sharma Kirana Store, credit limit 50000)',
    retailerWithKhata: '9800000002 (Ganesh General Store, outstanding 2060)',
    retailerPending: '9800000009 (Sita Pasal)',
    retailerSuspended: '9800000008 (Rai Store)',
    devOtp: '123456 (non-production only)',
    orders: `${order2.orderNo} delivered credit, DS-${YEAR}-000001 placed COD`,
    products: products.length,
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
