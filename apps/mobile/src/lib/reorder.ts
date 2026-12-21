import type { OrderItem, Product } from '../types';
import { maxQtyFor, minQtyFor, stockInfo } from './products';

export type ReorderSkipReason = 'not_found' | 'unavailable';

export interface ReorderPlan {
  /** Lines that can go straight back into the cart, already clamped to stock/MOQ. */
  lines: { product: Product; qty: number }[];
  /** Order items that cannot be reordered right now, with a reason. */
  skipped: { name: string; reason: ReorderSkipReason }[];
}

/**
 * Works out what a "Reorder" tap should put back in the cart.
 *
 * `products` maps an order item's product id to the current catalogue data
 * (null/undefined when the product has since been removed). Quantities are
 * clamped to what is orderable today so the cart never starts invalid.
 */
export function planReorder(
  items: Pick<OrderItem, 'productId' | 'productName' | 'qty'>[],
  products: Map<string, Product | null | undefined>,
): ReorderPlan {
  const lines: ReorderPlan['lines'] = [];
  const skipped: ReorderPlan['skipped'] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (seen.has(item.productId)) continue;
    seen.add(item.productId);

    const product = products.get(item.productId);
    if (!product) {
      skipped.push({ name: item.productName, reason: 'not_found' });
      continue;
    }
    if (!stockInfo(product).orderable) {
      skipped.push({ name: product.name, reason: 'unavailable' });
      continue;
    }

    const qty = Math.min(Math.max(item.qty, minQtyFor(product)), maxQtyFor(product));
    lines.push({ product, qty });
  }

  return { lines, skipped };
}
