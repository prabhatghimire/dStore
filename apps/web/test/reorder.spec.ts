import { planReorder, reorderSummary } from '../src/lib/reorder';
import type { Product } from '../src/lib/types';

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    sku: 'SKU-1',
    name: 'Sona Mansuli Rice',
    categoryId: 'c1',
    brand: 'dStore',
    description: null,
    imageUrl: null,
    unit: 'bag',
    price: 2450,
    mrp: null,
    moq: 1,
    stockQty: 20,
    lowStockThreshold: 5,
    isActive: true,
    isFeatured: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function item(productId: string, productName: string, qty: number) {
  return { productId, productName, qty };
}

function catalogue(...products: Product[]): Map<string, Product> {
  return new Map(products.map((p) => [p.id, p]));
}

describe('planReorder', () => {
  it('returns an empty plan when the order has no items', () => {
    expect(planReorder([], new Map())).toEqual({ lines: [], skipped: [] });
  });

  it('keeps orderable items in order with their quantities', () => {
    const rice = product({ id: 'p1', name: 'Rice', stockQty: 20, moq: 1 });
    const tea = product({ id: 'p2', name: 'Tea', stockQty: 10, moq: 2 });
    const plan = planReorder([item('p1', 'Rice', 3), item('p2', 'Tea', 4)], catalogue(rice, tea));

    expect(plan.skipped).toEqual([]);
    expect(plan.lines).toEqual([
      { product: rice, qty: 3 },
      { product: tea, qty: 4 },
    ]);
  });

  it('clamps quantities to the current MOQ and stock', () => {
    const p = product({ id: 'p1', stockQty: 5, moq: 2 });
    expect(planReorder([item('p1', 'Rice', 1)], catalogue(p)).lines[0].qty).toBe(2);
    expect(planReorder([item('p1', 'Rice', 99)], catalogue(p)).lines[0].qty).toBe(5);
  });

  it('skips products that no longer exist', () => {
    const plan = planReorder([item('gone', 'Old Product', 2)], new Map());
    expect(plan.lines).toEqual([]);
    expect(plan.skipped).toEqual([{ name: 'Old Product', reason: 'not_found' }]);
  });

  it('skips products that are out of stock or below MOQ', () => {
    const out = product({ id: 'p1', name: 'Rice', stockQty: 0 });
    const short = product({ id: 'p2', name: 'Tea', stockQty: 2, moq: 5 });
    const plan = planReorder([item('p1', 'Rice', 1), item('p2', 'Tea', 1)], catalogue(out, short));

    expect(plan.lines).toEqual([]);
    expect(plan.skipped).toEqual([
      { name: 'Rice', reason: 'unavailable' },
      { name: 'Tea', reason: 'unavailable' },
    ]);
  });

  it('does not plan the same product twice', () => {
    const rice = product({ id: 'p1', name: 'Rice' });
    const plan = planReorder([item('p1', 'Rice', 1), item('p1', 'Rice', 4)], catalogue(rice));
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0].qty).toBe(1);
  });
});

describe('reorderSummary', () => {
  it('celebrates a clean reorder', () => {
    expect(reorderSummary(1, 0)).toBe('Added 1 product to your cart.');
    expect(reorderSummary(2, 0)).toBe('Added 2 products to your cart.');
  });

  it('mentions skipped items', () => {
    expect(reorderSummary(2, 1)).toBe('Added 2 products to your cart. 1 unavailable item skipped.');
    expect(reorderSummary(1, 3)).toBe('Added 1 product to your cart. 3 unavailable items skipped.');
  });

  it('explains when nothing could be added', () => {
    expect(reorderSummary(0, 2)).toBe('None of these items are available right now.');
    expect(reorderSummary(0, 0)).toBe('Nothing was added to your cart.');
  });
});
