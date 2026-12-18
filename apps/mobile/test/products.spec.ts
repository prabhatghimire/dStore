import { maxQtyFor, minQtyFor, stockInfo } from '../src/lib/products';
import { makeProduct } from './helpers';

describe('mobile product stock helpers', () => {
  it('reports out of stock when there is nothing to sell', () => {
    const info = stockInfo(makeProduct({ stockQty: 0, moq: 1, lowStockThreshold: 5 }));
    expect(info).toEqual({ level: 'out', label: 'Out of stock', bg: '#FBE8E6', fg: '#C0392B', orderable: false });
  });

  it('treats stock below MOQ as not orderable', () => {
    const info = stockInfo(makeProduct({ stockQty: 2, moq: 3, lowStockThreshold: 5, unit: 'bag' }));
    expect(info.level).toBe('out');
    expect(info.orderable).toBe(false);
    expect(info.label).toBe('Only 2 bag left — below MOQ (3)');
  });

  it('warns when stock is at or below the low-stock threshold but still orderable', () => {
    const atThreshold = stockInfo(makeProduct({ stockQty: 5, moq: 1, lowStockThreshold: 5, unit: 'bag' }));
    expect(atThreshold).toEqual({
      level: 'low',
      label: 'Only 5 bag left',
      bg: '#FBF1DF',
      fg: '#B7791F',
      orderable: true,
    });
    const below = stockInfo(makeProduct({ stockQty: 2, moq: 2, lowStockThreshold: 5, unit: 'kg' }));
    expect(below.level).toBe('low');
    expect(below.orderable).toBe(true);
  });

  it('reports healthy stock as in stock and orderable', () => {
    expect(stockInfo(makeProduct({ stockQty: 20, moq: 1, lowStockThreshold: 5 }))).toEqual({
      level: 'ok',
      label: 'In stock',
      bg: '#E4F3EA',
      fg: '#1B8A4B',
      orderable: true,
    });
  });

  it('bounds order quantities by MOQ and available stock', () => {
    expect(minQtyFor(makeProduct({ moq: 3 }))).toBe(3);
    expect(minQtyFor(makeProduct({ moq: 0 }))).toBe(1);
    expect(maxQtyFor(makeProduct({ stockQty: 20 }))).toBe(20);
    expect(maxQtyFor(makeProduct({ stockQty: 0 }))).toBe(0);
    expect(maxQtyFor(makeProduct({ stockQty: -4 }))).toBe(0);
  });
});
