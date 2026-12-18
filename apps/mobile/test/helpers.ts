import type { LedgerEntry, Order, Product } from '../src/types';

export function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    sku: 'SKU-1',
    name: 'Sona Masoori Rice',
    categoryId: 'c1',
    brand: null,
    description: null,
    imageUrl: null,
    unit: 'bag',
    price: 600,
    mrp: 650,
    moq: 1,
    stockQty: 20,
    lowStockThreshold: 5,
    isActive: true,
    isFeatured: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

export function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'o1',
    orderNo: 'DS-2026-000001',
    status: 'PLACED',
    paymentMethod: 'COD',
    subtotal: 1200,
    deliveryCharge: 100,
    total: 1300,
    itemCount: 1,
    totalQty: 2,
    notes: null,
    deliveryDate: null,
    cancelReason: null,
    codCollectedAt: null,
    dispatchedAt: null,
    deliveredAt: null,
    createdAt: '2026-12-17T10:00:00.000Z',
    ...overrides,
  };
}

export function makeEntry(overrides: Partial<LedgerEntry> = {}): LedgerEntry {
  return {
    id: 'l1',
    type: 'CREDIT',
    direction: 'DEBIT',
    amount: 1300,
    balanceAfter: 1300,
    refType: 'ORDER',
    refId: 'o1',
    note: null,
    createdAt: '2026-12-17T10:00:00.000Z',
    ...overrides,
  };
}
