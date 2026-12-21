import { useEffect, useState } from 'react';
import { getProduct } from '../api/catalog';
import { getOrder, listOrders } from '../api/orders';
import { planReorder } from '../lib/reorder';
import type { Product } from '../types';

export interface BuyAgainItem {
  product: Product;
  qty: number;
}

/**
 * Products from the most recent order, ready to be added again.
 * Best effort: any failure simply hides the strip on Home.
 */
export function useBuyAgain(limit = 6) {
  const [items, setItems] = useState<BuyAgainItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await listOrders({ take: 1 });
        const last = list.items[0];
        if (!last) return;
        const detail = await getOrder(last.id);
        const orderItems = detail.items ?? [];
        if (orderItems.length === 0) return;
        const entries = await Promise.all(
          orderItems.map(async (item) => {
            try {
              return [item.productId, await getProduct(item.productId)] as const;
            } catch {
              return [item.productId, null] as const;
            }
          }),
        );
        const plan = planReorder(orderItems, new Map(entries));
        if (!cancelled) setItems(plan.lines.slice(0, limit));
      } catch {
        // Stay hidden when the last order cannot be loaded.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [limit]);

  return { items, loading };
}
