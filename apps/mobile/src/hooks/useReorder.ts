import { useCallback, useRef, useState } from 'react';
import { getProduct } from '../api/catalog';
import { errorMessage } from '../api/client';
import { getOrder } from '../api/orders';
import { useToast } from '../components/Toast';
import { capture } from '../lib/analytics';
import { planReorder, reorderSummary } from '../lib/reorder';
import { useCart } from '../store/CartContext';

/**
 * Puts a past order's items back into the cart.
 *
 * Fetches the order and its current product data first, so quantities are
 * clamped to today's stock/MOQ and removed products are reported, not added.
 */
export function useReorder() {
  const cart = useCart();
  const { showToast } = useToast();
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const busy = useRef(false);

  const reorder = useCallback(
    async (orderId: string) => {
      if (busy.current) return;
      busy.current = true;
      setReorderingId(orderId);
      try {
        const order = await getOrder(orderId);
        const items = order.items ?? [];
        if (items.length === 0) {
          showToast('This order has no items to reorder.', 'info');
          return;
        }
        const entries = await Promise.all(
          items.map(async (item) => {
            try {
              return [item.productId, await getProduct(item.productId)] as const;
            } catch {
              // Removed products are reported as skipped below.
              return [item.productId, null] as const;
            }
          }),
        );
        const plan = planReorder(items, new Map(entries));
        let added = 0;
        for (const line of plan.lines) {
          const result = cart.addItem(line.product, line.qty);
          if (result.ok) added += 1;
          else plan.skipped.push({ name: line.product.name, reason: 'unavailable' });
        }
        capture('reorder_used', { order_id: orderId, added, skipped: plan.skipped.length });
        showToast(reorderSummary(added, plan.skipped.length), added > 0 && plan.skipped.length === 0 ? 'success' : 'info');
      } catch (err) {
        showToast(errorMessage(err), 'error');
      } finally {
        busy.current = false;
        setReorderingId(null);
      }
    },
    [cart, showToast],
  );

  return { reorder, reorderingId };
}
