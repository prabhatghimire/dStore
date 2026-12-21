import { findExactProduct, mergeQuickLine, quickQty } from '../src/lib/quickOrder';
import { makeProduct } from './helpers';

describe('findExactProduct', () => {
  const rice = makeProduct({ id: 'p1', name: 'Rice', sku: 'SKU-001' });
  const tea = makeProduct({ id: 'p2', name: 'Tea', sku: 'SKU-002' });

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
    const out = makeProduct({ stockQty: 0 });
    expect(quickQty(out, 1)).toMatchObject({ ok: false, qty: 0 });
    expect(quickQty(out, 1).message).toContain('cannot be ordered right now');
  });

  it('rejects quantities below the minimum order', () => {
    const product = makeProduct({ moq: 2, unit: 'bag' });
    const result = quickQty(product, 1);
    expect(result.ok).toBe(false);
    expect(result.message).toBe('Minimum order for Sona Masoori Rice is 2 bag.');
  });

  it('clamps quantities above available stock', () => {
    const product = makeProduct({ stockQty: 5, unit: 'bag' });
    const result = quickQty(product, 99);
    expect(result).toEqual({
      ok: true,
      qty: 5,
      message: 'Only 5 bag available — quantity set to 5.',
    });
  });

  it('accepts valid quantities and floors decimals', () => {
    const product = makeProduct({ moq: 1, stockQty: 20 });
    expect(quickQty(product, 4)).toEqual({ ok: true, qty: 4 });
    expect(quickQty(product, 4.9)).toEqual({ ok: true, qty: 4 });
  });

  it('treats a missing quantity as zero', () => {
    const product = makeProduct({ moq: 1 });
    expect(quickQty(product, Number.NaN).ok).toBe(false);
  });
});

describe('mergeQuickLine', () => {
  const rice = makeProduct({ id: 'p1', name: 'Rice' });
  const tea = makeProduct({ id: 'p2', name: 'Tea' });

  it('appends new products', () => {
    expect(mergeQuickLine([], rice, 2)).toEqual([{ product: rice, qty: 2 }]);
    expect(mergeQuickLine([{ product: rice, qty: 2 }], tea, 1).map((l) => l.product.id)).toEqual(['p1', 'p2']);
  });

  it('updates an existing line in place instead of duplicating it', () => {
    const lines = [
      { product: rice, qty: 2 },
      { product: tea, qty: 1 },
    ];
    const next = mergeQuickLine(lines, rice, 7);
    expect(next).toEqual([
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
