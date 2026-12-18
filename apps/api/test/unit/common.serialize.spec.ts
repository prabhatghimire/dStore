import { BadRequestException } from '@nestjs/common';
import {
  iso,
  num,
  requireRetailerId,
  round2,
  serializeCategory,
  serializeLedgerEntry,
  serializeOrderDetail,
  serializeOrderEvent,
  serializeOrderItem,
  serializeOrderSummary,
  serializePayment,
  serializeProduct,
  serializeRetailer,
  serializeUser,
  slugify,
  toInt,
} from '../../src/common/serialize';

const decimal = (value: string) => ({ toString: () => value, toJSON: () => value });

describe('common/serialize', () => {
  describe('num and round2', () => {
    it('converts Decimal-like, string and numeric values', () => {
      expect(num(null)).toBe(0);
      expect(num(undefined)).toBe(0);
      expect(num('125.5')).toBe(125.5);
      expect(num(42)).toBe(42);
      expect(num(decimal('2450.75'))).toBe(2450.75);
    });

    it('rounds to paisa', () => {
      expect(round2(0.1 + 0.2)).toBe(0.3);
      expect(round2(123.456)).toBe(123.46);
      expect(round2(100)).toBe(100);
      expect(round2(-12.344)).toBe(-12.34);
      expect(round2(-12.346)).toBe(-12.35);
    });
  });

  describe('toInt', () => {
    it('returns the fallback for invalid or negative input', () => {
      expect(toInt(undefined, 20)).toBe(20);
      expect(toInt('abc', 20)).toBe(20);
      expect(toInt('-3', 20)).toBe(20);
      expect(toInt(Infinity, 20)).toBe(20);
      expect(toInt(NaN, 20)).toBe(20);
    });

    it('floors numbers, parses strings and clamps to max', () => {
      expect(toInt('25', 20)).toBe(25);
      expect(toInt('7.9', 20)).toBe(7);
      expect(toInt(30, 20, 100)).toBe(30);
      expect(toInt('500', 20)).toBe(100);
      expect(toInt(9999, 0, 1000)).toBe(1000);
      expect(toInt(0, 20)).toBe(0);
    });
  });

  describe('slugify', () => {
    it('lowercases, hyphenates and trims separators', () => {
      expect(slugify('Grocery & Staples')).toBe('grocery-staples');
      expect(slugify('  --Personal Care!!  ')).toBe('personal-care');
      expect(slugify('Snacks')).toBe('snacks');
      expect(slugify('!!!')).toBe('');
    });

    it('caps the slug at 60 characters', () => {
      expect(slugify('a'.repeat(80))).toHaveLength(60);
      expect(slugify(`${'word '.repeat(20)}`).length).toBeLessThanOrEqual(60);
    });
  });

  describe('requireRetailerId', () => {
    it('returns the id when present', () => {
      expect(requireRetailerId('ret-1')).toBe('ret-1');
    });

    it('throws a BadRequestException without a linked retailer', () => {
      expect(() => requireRetailerId(undefined)).toThrow(BadRequestException);
      expect(() => requireRetailerId('')).toThrow('No retailer is linked to this account');
    });
  });

  describe('iso', () => {
    it('serialises dates and maps empty values to null', () => {
      const d = new Date('2026-12-17T10:20:30.000Z');
      expect(iso(d)).toBe(d.toISOString());
      expect(iso(null)).toBeNull();
      expect(iso(undefined)).toBeNull();
    });
  });

  describe('category and product serialisers', () => {
    it('serialises a category with product count defaulting to zero', () => {
      const bare = serializeCategory({ id: 'c1', name: 'Snacks', slug: 'snacks', sortOrder: 3, isActive: true });
      expect(bare).toEqual({
        id: 'c1',
        name: 'Snacks',
        slug: 'snacks',
        imageUrl: null,
        sortOrder: 3,
        isActive: true,
        productCount: 0,
      });

      const counted = serializeCategory({
        id: 'c2',
        name: 'Drinks',
        slug: 'drinks',
        imageUrl: 'https://img/x.png',
        sortOrder: 1,
        isActive: false,
        _count: { products: 4 },
      });
      expect(counted.productCount).toBe(4);
      expect(counted.imageUrl).toBe('https://img/x.png');
    });

    it('serialises a product with numeric money fields and optional category', () => {
      const createdAt = new Date('2026-12-01T00:00:00.000Z');
      const updatedAt = new Date('2026-12-02T00:00:00.000Z');
      const out = serializeProduct({
        id: 'p1',
        sku: 'RICE-25',
        name: 'Rice 25kg',
        categoryId: 'c1',
        category: { id: 'c1', name: 'Staples', slug: 'staples' },
        brand: undefined,
        description: undefined,
        imageUrl: undefined,
        unit: 'bag',
        price: decimal('2450'),
        mrp: null,
        moq: 1,
        stockQty: 40,
        lowStockThreshold: 8,
        isActive: true,
        isFeatured: true,
        createdAt,
        updatedAt,
      });
      expect(out).toEqual({
        id: 'p1',
        sku: 'RICE-25',
        name: 'Rice 25kg',
        categoryId: 'c1',
        category: { id: 'c1', name: 'Staples', slug: 'staples' },
        brand: null,
        description: null,
        imageUrl: null,
        unit: 'bag',
        price: 2450,
        mrp: null,
        moq: 1,
        stockQty: 40,
        lowStockThreshold: 8,
        isActive: true,
        isFeatured: true,
        createdAt,
        updatedAt,
      });
    });
  });

  describe('retailer and user serialisers', () => {
    it('computes available credit as limit minus outstanding', () => {
      const out = serializeRetailer({
        id: 'r1',
        userId: 'u1',
        shopName: 'Sharma Kirana',
        ownerName: 'Ram Sharma',
        address: null,
        area: 'Kalanki',
        panVat: undefined,
        status: 'APPROVED',
        creditLimit: decimal('50000'),
        outstanding: decimal('2060'),
        createdAt: new Date('2026-12-01T00:00:00Z'),
        user: { name: 'Ram Sharma', phone: '9800000001' },
        _count: { orders: 3 },
      });
      expect(out).toMatchObject({
        id: 'r1',
        name: 'Ram Sharma',
        phone: '9800000001',
        status: 'APPROVED',
        creditLimit: 50000,
        outstanding: 2060,
        availableCredit: 47940,
        ordersCount: 3,
        address: null,
        panVat: null,
      });
    });

    it('omits ordersCount without a count and falls back to ownerName', () => {
      const out = serializeRetailer({
        id: 'r2',
        userId: 'u2',
        shopName: 'Sita Pasal',
        ownerName: 'Sita Devi',
        status: 'PENDING',
        creditLimit: 0,
        outstanding: 0,
        createdAt: new Date('2026-12-01T00:00:00Z'),
      });
      expect(out.name).toBe('Sita Devi');
      expect(out.phone).toBeNull();
      expect(out).not.toHaveProperty('ordersCount');
      expect(serializeRetailer({ id: 'r3', shopName: 'X', ownerName: 'Y', creditLimit: decimal('1000.5'), outstanding: decimal('2000.25') }).availableCredit).toBe(-999.75);
    });

    it('merges extra data and serialises users', () => {
      const out = serializeRetailer(
        { id: 'r1', shopName: 'S', ownerName: 'O', status: 'APPROVED', creditLimit: 100, outstanding: 0, createdAt: new Date() },
        { stats: { totalOrders: 2 } },
      );
      expect((out as { stats?: unknown }).stats).toEqual({ totalOrders: 2 });
      expect(serializeUser({ id: 'u1', name: 'Admin', email: null, phone: '9800000000', role: 'ADMIN' })).toEqual({
        id: 'u1',
        name: 'Admin',
        email: null,
        phone: '9800000000',
        role: 'ADMIN',
      });
    });
  });

  describe('order serialisers', () => {
    const baseOrder = {
      id: 'o1',
      orderNo: 'DS-2026-000001',
      status: 'PLACED',
      paymentMethod: 'COD',
      subtotal: decimal('1200'),
      deliveryCharge: decimal('100'),
      total: decimal('1300'),
      notes: null,
      deliveryDate: new Date('2026-12-20T00:00:00.000Z'),
      cancelReason: null,
      codCollectedAt: null,
      dispatchedAt: null,
      deliveredAt: null,
      createdAt: new Date('2026-12-17T10:00:00.000Z'),
    };

    it('summarises items and counts', () => {
      const out = serializeOrderSummary({
        ...baseOrder,
        items: [
          { id: 'i1', productId: 'p1', productName: 'A', unit: 'kg', qty: 2, unitPrice: decimal('500'), lineTotal: decimal('1000') },
          { id: 'i2', productId: 'p2', productName: 'B', unit: 'kg', qty: 3, unitPrice: decimal('100'), lineTotal: decimal('300') },
        ],
      });
      expect(out).toMatchObject({
        subtotal: 1200,
        deliveryCharge: 100,
        total: 1300,
        itemCount: 2,
        totalQty: 5,
        deliveryDate: '2026-12-20',
        notes: null,
      });
      expect(out.items).toHaveLength(2);
      expect(out.items?.[0]).toMatchObject({ unitPrice: 500, lineTotal: 1000 });
    });

    it('falls back to _count when items are not included', () => {
      const out = serializeOrderSummary({ ...baseOrder, deliveryDate: null, _count: { items: 4 } });
      expect(out.itemCount).toBe(4);
      expect(out.totalQty).toBeUndefined();
      expect(out.deliveryDate).toBeNull();
    });

    it('includes retailer contact details when loaded', () => {
      const out = serializeOrderDetail({
        ...baseOrder,
        retailer: {
          id: 'r1',
          shopName: 'Sharma Kirana',
          ownerName: 'Ram',
          outstanding: decimal('500'),
          creditLimit: decimal('3000'),
          user: { phone: '9800000001' },
        },
        events: [
          {
            id: 'e1',
            fromStatus: null,
            toStatus: 'PLACED',
            note: 'Order placed',
            actorRole: 'RETAILER',
            createdAt: new Date('2026-12-17T10:00:00.000Z'),
          },
        ],
        items: [],
      });
      expect(out.retailer).toEqual({
        id: 'r1',
        shopName: 'Sharma Kirana',
        ownerName: 'Ram',
        phone: '9800000001',
        area: null,
        outstanding: 500,
        creditLimit: 3000,
      });
      expect(out.events).toHaveLength(1);
      expect(out.events?.[0]).toMatchObject({ fromStatus: null, toStatus: 'PLACED', note: 'Order placed' });
      expect(serializeOrderItem({ id: 'i', productId: 'p', productName: 'N', unit: 'u', qty: 1, unitPrice: decimal('10'), lineTotal: decimal('10') })).toEqual({
        id: 'i',
        productId: 'p',
        productName: 'N',
        unit: 'u',
        qty: 1,
        unitPrice: 10,
        lineTotal: 10,
      });
      expect(serializeOrderEvent({ id: 'e', toStatus: 'PLACED', actorRole: 'ADMIN', createdAt: new Date() })).toMatchObject({
        fromStatus: null,
        note: null,
      });
    });
  });

  describe('ledger and payment serialisers', () => {
    it('normalises money and optional fields', () => {
      expect(
        serializeLedgerEntry({
          id: 'l1',
          type: 'PAYMENT',
          direction: 'CREDIT',
          amount: decimal('1000'),
          balanceAfter: decimal('1500'),
          refType: 'PAYMENT',
          refId: 'pay1',
          note: 'Cash',
          createdAt: new Date('2026-12-17T10:00:00.000Z'),
        }),
      ).toMatchObject({ amount: 1000, balanceAfter: 1500, refType: 'PAYMENT', refId: 'pay1', note: 'Cash' });

      expect(serializeLedgerEntry({ id: 'l2', type: 'ADJUSTMENT', direction: 'DEBIT', amount: decimal('10'), balanceAfter: decimal('10'), createdAt: new Date() })).toMatchObject({
        refType: null,
        refId: null,
        note: null,
      });

      expect(
        serializePayment({
          id: 'pay1',
          amount: decimal('750.5'),
          method: 'ESEWA',
          reference: undefined,
          note: undefined,
          receivedAt: new Date('2026-12-17T10:00:00.000Z'),
          createdAt: new Date('2026-12-17T10:00:00.000Z'),
        }),
      ).toMatchObject({ amount: 750.5, method: 'ESEWA', reference: null, note: null });
    });
  });
});
