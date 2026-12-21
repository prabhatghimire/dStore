import {
  isProductLike,
  maxQtyFor,
  minQtyFor,
  parseStored,
  reconcileLine,
  stockInfo,
} from '../src/lib/cart';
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
    unit: 'kg',
    price: 100,
    mrp: null,
    moq: 1,
    stockQty: 10,
    lowStockThreshold: 3,
    isActive: true,
    isFeatured: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('isProductLike', () => {
  it('accepts a product snapshot with the fields the cart relies on', () => {
    expect(isProductLike(product())).toBe(true);
  });

  it('rejects non-objects and snapshots missing required fields', () => {
    expect(isProductLike(null)).toBe(false);
    expect(isProductLike('product')).toBe(false);
    expect(isProductLike({})).toBe(false);
    expect(isProductLike({ ...product(), stockQty: '10' })).toBe(false);
    expect(isProductLike({ ...product(), moq: undefined })).toBe(false);
  });
});

describe('parseStored', () => {
  it('returns an empty cart for missing or corrupt storage', () => {
    expect(parseStored(null)).toEqual([]);
    expect(parseStored('')).toEqual([]);
    expect(parseStored('{not json')).toEqual([]);
    expect(parseStored('{"lines":[]}')).toEqual([]);
  });

  it('drops malformed entries, duplicates and invalid quantities', () => {
    const raw = JSON.stringify([
      { product: product({ id: 'a' }), qty: 2 },
      { product: product({ id: 'a' }), qty: 5 },
      { product: { id: 'b', name: 'Broken' }, qty: 1 },
      { product: product({ id: 'c' }), qty: 0 },
      { product: product({ id: 'd' }), qty: Number.NaN },
      'nonsense',
      null,
      { product: product({ id: 'e' }), qty: 3.9 },
    ]);
    const lines = parseStored(raw);
    expect(lines.map((l) => l.product.id)).toEqual(['a', 'e']);
    expect(lines[0].qty).toBe(2);
    expect(lines[1].qty).toBe(3);
  });
});

describe('reconcileLine', () => {
  it('removes products that are out of stock', () => {
    const result = reconcileLine({ product: product(), qty: 2 }, product({ stockQty: 0 }));
    expect(result.line).toBeNull();
    expect(result.notice).toBe('Sona Mansuli Rice is now out of stock and was removed from your cart.');
  });

  it('removes products whose stock is below the minimum order', () => {
    const result = reconcileLine({ product: product(), qty: 2 }, product({ stockQty: 2, moq: 5 }));
    expect(result.line).toBeNull();
    expect(result.notice).toBe(
      'Sona Mansuli Rice has only 2 kg left — below the minimum order of 5. It was removed from your cart.',
    );
  });

  it('clamps quantities into the orderable range and explains why', () => {
    const tooMany = reconcileLine({ product: product(), qty: 20 }, product({ stockQty: 10, moq: 1 }));
    expect(tooMany.line).toEqual({ product: product({ stockQty: 10, moq: 1 }), qty: 10 });
    expect(tooMany.notice).toBe(
      'Sona Mansuli Rice: quantity changed to 10 kg (available stock is 10).',
    );

    const tooFew = reconcileLine({ product: product(), qty: 0 }, product({ stockQty: 10, moq: 5 }));
    expect(tooFew.line?.qty).toBe(5);
    expect(tooFew.notice).toContain('quantity changed to 5 kg');
  });

  it('returns the fresh product snapshot without a notice when the line is valid', () => {
    const fresh = product({ stockQty: 10, price: 120 });
    const result = reconcileLine({ product: product(), qty: 4 }, fresh);
    expect(result.notice).toBeUndefined();
    expect(result.line).toEqual({ product: fresh, qty: 4 });
  });
});

describe('stockInfo', () => {
  it('marks empty stock as not orderable', () => {
    expect(stockInfo(product({ stockQty: 0 }))).toMatchObject({
      level: 'out',
      label: 'Out of stock',
      orderable: false,
    });
  });

  it('marks stock below MOQ as not orderable', () => {
    expect(stockInfo(product({ stockQty: 2, moq: 5 }))).toMatchObject({
      level: 'out',
      label: 'Only 2 kg left — below MOQ (5)',
      orderable: false,
    });
  });

  it('flags low stock as orderable', () => {
    expect(stockInfo(product({ stockQty: 4, lowStockThreshold: 5 }))).toMatchObject({
      level: 'low',
      label: 'Only 4 kg left',
      orderable: true,
    });
  });

  it('reports healthy stock', () => {
    expect(stockInfo(product({ stockQty: 40, lowStockThreshold: 5 }))).toMatchObject({
      level: 'ok',
      label: 'In stock',
      orderable: true,
    });
  });
});

describe('quantity helpers', () => {
  it('never returns a minimum below one', () => {
    expect(minQtyFor({ moq: 0 })).toBe(1);
    expect(minQtyFor({ moq: 5 })).toBe(5);
  });

  it('never returns a negative maximum', () => {
    expect(maxQtyFor({ stockQty: -2 })).toBe(0);
    expect(maxQtyFor({ stockQty: 7 })).toBe(7);
  });
});
