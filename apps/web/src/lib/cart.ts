import type { Product } from './types';

export interface CartLine {
  /** Snapshot of the product when it was added; refreshed whenever fresh data arrives. */
  product: Product;
  qty: number;
}

/** Guards against legacy or hand-edited carts in storage. */
export function isProductLike(value: unknown): value is Product {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    typeof p.price === 'number' &&
    typeof p.stockQty === 'number' &&
    typeof p.moq === 'number'
  );
}

/** Parses the persisted cart, dropping malformed entries and duplicate product lines. */
export function parseStored(raw: string | null): CartLine[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const lines: CartLine[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const { product, qty } = entry as { product?: unknown; qty?: unknown };
      if (!isProductLike(product) || typeof qty !== 'number' || !Number.isFinite(qty) || qty < 1) continue;
      if (lines.some((l) => l.product.id === product.id)) continue;
      lines.push({ product, qty: Math.floor(qty) });
    }
    return lines;
  } catch {
    return [];
  }
}

export interface ReconcileResult {
  line: CartLine | null;
  notice?: string;
}

/** Applies the same MOQ/stock rules the API enforces so the shopkeeper never builds an invalid cart. */
export function reconcileLine(line: CartLine, fresh: Product): ReconcileResult {
  const { stockQty, moq, unit, name } = fresh;
  if (stockQty <= 0) {
    return { line: null, notice: `${name} is now out of stock and was removed from your cart.` };
  }
  if (stockQty < moq) {
    return {
      line: null,
      notice: `${name} has only ${stockQty} ${unit} left — below the minimum order of ${moq}. It was removed from your cart.`,
    };
  }
  const clamped = Math.min(Math.max(line.qty, moq), stockQty);
  if (clamped !== line.qty) {
    return {
      line: { product: fresh, qty: clamped },
      notice: `${name}: quantity changed to ${clamped} ${unit} (available stock is ${stockQty}).`,
    };
  }
  return { line: { product: fresh, qty: clamped } };
}

// ------------------------------------------------------------ stock helpers

export type StockLevel = 'ok' | 'low' | 'out';

export interface StockInfo {
  level: StockLevel;
  label: string;
  /** Tailwind background + text classes for a stock pill. */
  bg: string;
  fg: string;
  /** True when the product can be added to the cart right now. */
  orderable: boolean;
}

/**
 * A product is orderable only when stock covers the minimum order quantity.
 * That keeps the shopkeeper from building a cart the server will reject.
 */
export function stockInfo(product: Pick<Product, 'stockQty' | 'moq' | 'lowStockThreshold' | 'unit'>): StockInfo {
  const { stockQty, moq, lowStockThreshold, unit } = product;
  if (stockQty <= 0) {
    return { level: 'out', label: 'Out of stock', bg: 'bg-danger-50', fg: 'text-danger', orderable: false };
  }
  if (stockQty < moq) {
    return {
      level: 'out',
      label: `Only ${stockQty} ${unit} left — below MOQ (${moq})`,
      bg: 'bg-danger-50',
      fg: 'text-danger',
      orderable: false,
    };
  }
  if (stockQty <= lowStockThreshold) {
    return {
      level: 'low',
      label: `Only ${stockQty} ${unit} left`,
      bg: 'bg-warn-50',
      fg: 'text-warn',
      orderable: true,
    };
  }
  return { level: 'ok', label: 'In stock', bg: 'bg-success-50', fg: 'text-success', orderable: true };
}

/** Lowest quantity a shopkeeper may order for this product (capped if stock is short). */
export function minQtyFor(product: Pick<Product, 'moq'>): number {
  return Math.max(1, product.moq);
}

export function maxQtyFor(product: Pick<Product, 'stockQty'>): number {
  return Math.max(0, product.stockQty);
}
