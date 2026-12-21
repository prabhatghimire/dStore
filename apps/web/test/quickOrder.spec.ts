import { findExactProduct, mergeQuickLine, quickQty } from '../src/lib/quickOrder';
import type { Product } from '../src/lib/types';

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    sku: 'SKU-001',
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

describe('findExactProduct', () => {
  const rice = product({ id: 'p1', name: 'Rice', sku: 'SKU-001' });
  const tea = product({ id: 'p2', name: 'Tea', sku: 'SKU-002' });

  it('matches the SKU exactly, ignoring case and surrounding spaces', () => {
    expect(findExactProduct([rice, tea], ' sku-001 ')?.id).toBe('p1');
    expect(findExactProduct([rice, tea], 'SKU-002')?.id).toBe('p2');
  });

  it('does not match partial codes or empty input', () => {
    expect(findExactProduct([rice, tea], 'SKU')).toBeNull();
    expect(findExactProduct([rice, tea], 'SKU-0011')).toBeNull();
    expect(findExactProduct([rice, tea], '   ')).toBeNull();
  });
});

describe('quickQty', () => {
  it('rejects products that cannot be ordered right now', () => {
    const out = product({ stockQty: 0 });
    expect(quickQty(out, 1)).toMatchObject({ ok: false, qty: 0 });
    expect(quickQty(out, 1).message).toContain('cannot be ordered right now');
  });

  it('rejects quantities below the minimum order', () => {
    const p = product({ moq: 2, unit: 'bag' });
    const result = quickQty(p, 1);
    expect(result.ok).toBe(false);
    expect(result.message).toBe('Minimum order for Sona Mansuli Rice is 2 bag.');
  });

  it('clamps quantities above available stock', () => {
    const p = product({ stockQty: 5, unit: 'bag' });
    expect(quickQty(p, 99)).toEqual({
      ok: true,
      qty: 5,
      message: 'Only 5 bag available — quantity set to 5.',
    });
  });

  it('accepts valid quantities and floors decimals', () => {
    const p = product({ moq: 1, stockQty: 20 });
    expect(quickQty(p, 4)).toEqual({ ok: true, qty: 4 });
    expect(quickQty(p, 4.9)).toEqual({ ok: true, qty: 4 });
  });

  it('treats a missing quantity as zero', () => {
    expect(quickQty(product({ moq: 1 }), Number.NaN).ok).toBe(false);
  });
});

describe('mergeQuickLine', () => {
  const rice = product({ id: 'p1', name: 'Rice' });
  const tea = product({ id: 'p2', name: 'Tea' });

  it('appends new products', () => {
    expect(mergeQuickLine([], rice, 2)).toEqual([{ product: rice, qty: 2 }]);
    expect(mergeQuickLine([{ product: rice, qty: 2 }], tea, 1).map((l) => l.product.id)).toEqual(['p1', 'p2']);
  });

  it('updates an existing line in place instead of duplicating it', () => {
    const lines = [
      { product: rice, qty: 2 },
      { product: tea, qty: 1 },
    ];
    expect(mergeQuickLine(lines, rice, 7)).toEqual([
      { product: rice, qty: 7 },
      { product: tea, qty: 1 },
    ]);
  });

  it('does not mutate the input list', () => {
    const lines = [{ product: rice, qty: 2 }];
    mergeQuickLine(lines, tea, 1);
    expect(lines).toEqual([{ product: rice, qty: 2 }]);
  });
});
