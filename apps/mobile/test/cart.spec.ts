import { isProductLike, parseStored, reconcileLine } from '../src/lib/cart';
import { makeProduct } from './helpers';

describe('mobile cart persistence helpers', () => {
  describe('isProductLike', () => {
    it('accepts product snapshots with the numeric fields the cart needs', () => {
      expect(isProductLike(makeProduct())).toBe(true);
      expect(
        isProductLike({ id: 'p1', name: 'Rice', price: 600, stockQty: 10, moq: 1 }),
      ).toBe(true);
    });

    it('rejects missing, malformed or partially numeric snapshots', () => {
      expect(isProductLike(null)).toBe(false);
      expect(isProductLike('product')).toBe(false);
      expect(isProductLike({})).toBe(false);
      expect(isProductLike({ id: 'p1', name: 'Rice', price: '600', stockQty: 10, moq: 1 })).toBe(false);
      expect(isProductLike({ id: 'p1', name: 'Rice', price: 600, stockQty: 10 })).toBe(false);
      expect(isProductLike({ id: 1, name: 'Rice', price: 600, stockQty: 10, moq: 1 })).toBe(false);
    });
  });

  describe('parseStored', () => {
    it('returns an empty cart for absent or corrupt storage', () => {
      expect(parseStored(null)).toEqual([]);
      expect(parseStored('')).toEqual([]);
      expect(parseStored('{not json')).toEqual([]);
      expect(parseStored('{"product": {}}')).toEqual([]);
      expect(parseStored('"text"')).toEqual([]);
      expect(parseStored('123')).toEqual([]);
    });

    it('keeps valid lines, floors fractional quantities and drops bad entries', () => {
      const rice = makeProduct({ id: 'p1' });
      const oil = makeProduct({ id: 'p2', name: 'Oil', price: 100 });
      const raw = JSON.stringify([
        { product: rice, qty: 2.9 },
        { product: oil, qty: '3' },
        { product: { id: 'p3' }, qty: 1 },
        { product: makeProduct({ id: 'p4' }), qty: 0 },
        { product: makeProduct({ id: 'p5' }), qty: -1 },
        { product: makeProduct({ id: 'p6' }), qty: Number.NaN },
        null,
        'garbage',
        { product: makeProduct({ id: 'p7' }), qty: 1 },
      ]);
      expect(parseStored(raw)).toEqual([
        { product: rice, qty: 2 },
        { product: makeProduct({ id: 'p7' }), qty: 1 },
      ]);
      expect(parseStored('null')).toEqual([]);
    });

    it('drops duplicate lines for the same product keeping the first', () => {
      const first = makeProduct({ id: 'p1', name: 'First' });
      const second = makeProduct({ id: 'p1', name: 'Second' });
      const raw = JSON.stringify([
        { product: first, qty: 2 },
        { product: second, qty: 5 },
      ]);
      expect(parseStored(raw)).toEqual([{ product: first, qty: 2 }]);
    });
  });

  describe('reconcileLine', () => {
    it('removes a line whose product sold out', () => {
      const result = reconcileLine(
        { product: makeProduct({ stockQty: 5 }), qty: 2 },
        makeProduct({ stockQty: 0, name: 'Sona Masoori Rice' }),
      );
      expect(result.line).toBeNull();
      expect(result.notice).toBe('Sona Masoori Rice is now out of stock and was removed from your cart.');
    });

    it('removes a line when remaining stock is below MOQ', () => {
      const result = reconcileLine(
        { product: makeProduct({ stockQty: 5 }), qty: 2 },
        makeProduct({ stockQty: 2, moq: 3, unit: 'bag', name: 'Basmati Rice' }),
      );
      expect(result.line).toBeNull();
      expect(result.notice).toBe(
        'Basmati Rice has only 2 bag left — below the minimum order of 3. It was removed from your cart.',
      );
    });

    it('clamps quantity down to available stock with a notice', () => {
      const fresh = makeProduct({ stockQty: 4, moq: 1, unit: 'bag', name: 'Sunflower Oil' });
      const result = reconcileLine({ product: makeProduct({ stockQty: 10 }), qty: 8 }, fresh);
      expect(result.line).toEqual({ product: fresh, qty: 4 });
      expect(result.notice).toBe('Sunflower Oil: quantity changed to 4 bag (available stock is 4).');
    });

    it('raises quantity up to MOQ with a notice', () => {
      const fresh = makeProduct({ stockQty: 10, moq: 3, unit: 'bag', name: 'Basmati Rice' });
      const result = reconcileLine({ product: makeProduct(), qty: 1 }, fresh);
      expect(result.line).toEqual({ product: fresh, qty: 3 });
      expect(result.notice).toBe('Basmati Rice: quantity changed to 3 bag (available stock is 10).');
    });

    it('refreshes the product snapshot silently when the quantity is still valid', () => {
      const fresh = makeProduct({ stockQty: 10, moq: 2, name: 'Fresh', price: 550 });
      const result = reconcileLine({ product: makeProduct({ price: 600 }), qty: 2 }, fresh);
      expect(result.line).toEqual({ product: fresh, qty: 2 });
      expect(result.notice).toBeUndefined();
      expect(result.line?.product).toBe(fresh);
    });

    it('clamps to stock when stock is also the upper bound at exactly MOQ', () => {
      const fresh = makeProduct({ stockQty: 3, moq: 3, unit: 'bag', name: 'Ghee' });
      const result = reconcileLine({ product: makeProduct(), qty: 5 }, fresh);
      expect(result.line).toEqual({ product: fresh, qty: 3 });
      expect(result.notice).toBe('Ghee: quantity changed to 3 bag (available stock is 3).');
    });
  });
});
