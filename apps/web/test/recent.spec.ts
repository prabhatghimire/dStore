import { MAX_RECENT, parseRecent, pushRecent } from '../src/lib/recent';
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

describe('parseRecent', () => {
  it('returns an empty list for missing or corrupt storage', () => {
    expect(parseRecent(null)).toEqual([]);
    expect(parseRecent('')).toEqual([]);
    expect(parseRecent('{not json')).toEqual([]);
    expect(parseRecent('{"items":[]}')).toEqual([]);
  });

  it('keeps valid products in order and drops invalid or duplicate entries', () => {
    const rice = product({ id: 'p1', name: 'Rice' });
    const tea = product({ id: 'p2', name: 'Tea' });
    const raw = JSON.stringify([rice, { id: 'broken' }, tea, rice, null]);
    expect(parseRecent(raw).map((p) => p.id)).toEqual(['p1', 'p2']);
  });

  it('caps the list at the maximum', () => {
    const raw = JSON.stringify(Array.from({ length: 20 }, (_, i) => product({ id: `p${i}` })));
    expect(parseRecent(raw)).toHaveLength(MAX_RECENT);
  });
});

describe('pushRecent', () => {
  const rice = product({ id: 'p1', name: 'Rice' });
  const tea = product({ id: 'p2', name: 'Tea' });
  const oil = product({ id: 'p3', name: 'Oil' });

  it('puts the newest product first', () => {
    expect(pushRecent([rice, tea], oil).map((p) => p.id)).toEqual(['p3', 'p1', 'p2']);
  });

  it('moves an existing product to the front instead of duplicating it', () => {
    expect(pushRecent([rice, tea], tea).map((p) => p.id)).toEqual(['p2', 'p1']);
  });

  it('caps the list', () => {
    const items = [rice, tea, oil];
    expect(pushRecent(items, product({ id: 'p4' }), 2).map((p) => p.id)).toEqual(['p4', 'p1']);
  });

  it('does not mutate the input list', () => {
    const items = [rice];
    pushRecent(items, tea);
    expect(items).toEqual([rice]);
  });
});
