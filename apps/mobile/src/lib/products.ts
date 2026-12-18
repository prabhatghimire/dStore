import { Product } from '../types';
import { colors } from '../theme';

export type StockLevel = 'ok' | 'low' | 'out';

export interface StockInfo {
  level: StockLevel;
  label: string;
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
    return { level: 'out', label: 'Out of stock', bg: colors.redSoft, fg: colors.red, orderable: false };
  }
  if (stockQty < moq) {
    return {
      level: 'out',
      label: `Only ${stockQty} ${unit} left — below MOQ (${moq})`,
      bg: colors.redSoft,
      fg: colors.red,
      orderable: false,
    };
  }
  if (stockQty <= lowStockThreshold) {
    return {
      level: 'low',
      label: `Only ${stockQty} ${unit} left`,
      bg: colors.amberSoft,
      fg: colors.amber,
      orderable: true,
    };
  }
  return { level: 'ok', label: 'In stock', bg: colors.greenSoft, fg: colors.green, orderable: true };
}

/** Lowest quantity a shopkeeper may order for this product (capped if stock is short). */
export function minQtyFor(product: Pick<Product, 'moq'>): number {
  return Math.max(1, product.moq);
}

export function maxQtyFor(product: Pick<Product, 'stockQty'>): number {
  return Math.max(0, product.stockQty);
}
