import { isSaved, parseSaved, toggleSaved } from '../src/lib/saved';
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

describe('parseSaved', () => {
  it('returns an empty list for missing or corrupt storage', () => {
    expect(parseSaved(null)).toEqual([]);
    expect(parseSaved('')).toEqual([]);
    expect(parseSaved('{not json')).toEqual([]);
    expect(parseSaved('{"items":[]}')).toEqual([]);
  });

  it('keeps valid products in order and drops invalid or duplicate entries', () => {
    const rice = product({ id: 'p1', name: 'Rice' });
    const tea = product({ id: 'p2', name: 'Tea' });
    const raw = JSON.stringify([rice, { id: 'broken' }, tea, rice, null, 'nope']);
    expect(parseSaved(raw).map((p) => p.id)).toEqual(['p1', 'p2']);
  });
});

describe('toggleSaved', () => {
  const rice = product({ id: 'p1', name: 'Rice' });
  const tea = product({ id: 'p2', name: 'Tea' });

  it('adds a new product to the front', () => {
    expect(toggleSaved([rice], tea).map((p) => p.id)).toEqual(['p2', 'p1']);
  });

  it('removes a product that is already saved', () => {
    expect(toggleSaved([rice, tea], rice).map((p) => p.id)).toEqual(['p2']);
  });

  it('does not mutate the input list', () => {
    const items = [rice];
    toggleSaved(items, tea);
    toggleSaved(items, rice);
    expect(items).toEqual([rice]);
  });
});

describe('isSaved', () => {
  it('matches by product id', () => {
    const items = [product({ id: 'p1' })];
    expect(isSaved(items, 'p1')).toBe(true);
    expect(isSaved(items, 'p2')).toBe(false);
    expect(isSaved([], 'p1')).toBe(false);
  });
});
