import type { Product } from '../types';
import { maxQtyFor, minQtyFor, stockInfo } from './products';

export interface QuickLine {
  product: Product;
  qty: number;
}

/** Finds the product whose SKU matches the typed code exactly (case-insensitive). */
export function findExactProduct(products: Product[], code: string): Product | null {
  const clean = code.trim().toLowerCase();
  if (!clean) return null;
  return products.find((p) => p.sku.trim().toLowerCase() === clean) ?? null;
}

export interface QuickQtyResult {
  ok: boolean;
  qty: number;
  message?: string;
}

/** Validates a quantity against today's stock and MOQ, clamping when needed. */
export function quickQty(product: Product, qty: number): QuickQtyResult {
  const stock = stockInfo(product);
  if (!stock.orderable) {
    return {
      ok: false,
      qty: 0,
      message: `${product.name} cannot be ordered right now (${stock.label.toLowerCase()}).`,
    };
  }
  const min = minQtyFor(product);
  const max = maxQtyFor(product);
  const wanted = Math.floor(Number.isFinite(qty) ? qty : 0);
  if (wanted < min) {
    return { ok: false, qty: min, message: `Minimum order for ${product.name} is ${min} ${product.unit}.` };
  }
  if (wanted > max) {
    return { ok: true, qty: max, message: `Only ${max} ${product.unit} available — quantity set to ${max}.` };
  }
  return { ok: true, qty: wanted };
}

/** Adds or updates a line, keeping exactly one line per product. */
export function mergeQuickLine(lines: QuickLine[], product: Product, qty: number): QuickLine[] {
  const index = lines.findIndex((l) => l.product.id === product.id);
  if (index === -1) return [...lines, { product, qty }];
  return lines.map((line, i) => (i === index ? { product, qty } : line));
}
